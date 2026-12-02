-- =====================================================
-- Fuo Tools · Supabase 增量脚本 v8（v0.9.9）
-- 执行位置：Supabase 控制台 → SQL Editor → 粘贴全部 → Run
-- 幂等：可重复执行，不会破坏已有数据
-- 前置：supabase-setup.sql（profiles 表）
--
-- 主题：profiles 匿名读收紧（安全审计跟进项）
--
--   【收紧前】profiles_select_all = using(true)：
--     任何拿到 anon key 的人可以整表读出全部账号的
--     用户名 + 邮箱（拖库面）。登录反查 / 注册预检 /
--     公开页其实只需要「精确匹配单行」和「脱敏列」。
--
--   【收紧后】三件套，功能完全不变：
--     1) 三个 security definer RPC（精确匹配，替代匿名直查）：
--        · lookup_login_email(用户名)      登录反查邮箱
--        · check_username_free(用户名)     注册重名预检
--        · check_email_free(邮箱)          注册邮箱预检
--     2) public_profiles 脱敏视图（无 email 列）：
--        /u/ 公开主页、/n/ 公开笔记页作者显示改走此视图
--     3) profiles_select_all 收紧为「自己 或 System」：
--        · 自己那行：侧栏 / 设置页 / 封禁检查（读自己）
--        · System：管理台用户表 / Terminal users·find（管理命令）
--        匿名从此无法批量读 profiles，email 只对本人与 System 可见
--
-- ⚠ 上线顺序：先执行本脚本，再上传 v0.9.9 前端。
--   顺序反了登录/注册会提示「函数不存在」，按提示执行本脚本即可。
-- =====================================================

-- ============================================
-- 1) is_system() 兜底重建
--    （与 supabase-feedback.sql 定义完全一致；为「只执行过 setup
--      系列、没跑过 feedback 修复版」的库兜底，重复执行无副作用）
-- ============================================
create or replace function public.is_system()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.username = 'System'
  );
$$;

grant execute on function public.is_system() to anon, authenticated;

-- ============================================
-- 2) 三个 RPC（security definer：以表所有者身份读 profiles，
--    不受 RLS 求值影响；内部只做精确匹配单行查询）
-- ============================================

-- 2a) 登录反查：用户名 → 邮箱（查不到返回 null）
--     精确匹配，与原 eq('username', x) 行为一致（区分大小写）
drop function if exists public.lookup_login_email(text);
create function public.lookup_login_email(p_username text)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select email
  from public.profiles
  where username = trim(coalesce(p_username, ''))
  limit 1;
$$;

-- 2b) 注册重名预检：true = 可用
drop function if exists public.check_username_free(text);
create function public.check_username_free(p_username text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select not exists (
    select 1 from public.profiles
    where username = trim(coalesce(p_username, ''))
  );
$$;

-- 2c) 注册邮箱预检：true = 可用（统一小写，与原前端行为一致）
drop function if exists public.check_email_free(text);
create function public.check_email_free(p_email text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select not exists (
    select 1 from public.profiles
    where email = lower(trim(coalesce(p_email, '')))
  );
$$;

-- 执行权限：登录前（anon）也要能调；显式 revokePUBLIC 再逐个 grant
-- （与 v7 admin_reset_password 同款权限锁定写法）
revoke all on function public.lookup_login_email(text)   from public;
revoke all on function public.check_username_free(text)  from public;
revoke all on function public.check_email_free(text)     from public;
grant execute on function public.lookup_login_email(text)  to anon, authenticated;
grant execute on function public.check_username_free(text) to anon, authenticated;
grant execute on function public.check_email_free(text)    to anon, authenticated;

-- ============================================
-- 3) public_profiles 脱敏视图
--    列级脱敏：id / username / bio / status / created_at，
--    不含 email。视图以所有者身份执行（security_invoker=off 显式声明），
--    匿名访客可见的只是公开主页本就要展示的目录信息。
--    /u/ 主页与 /n/ 公开笔记页（v0.9.9 前端起）改查此视图。
-- ============================================
drop view if exists public.profiles_public;
create view public.profiles_public as
  select id, username, bio, status, created_at
  from public.profiles;

alter view public.profiles_public set (security_invoker = off);

grant select on public.profiles_public to anon, authenticated;

-- ============================================
-- 4) profiles_select_all 收紧：自己 或 System
--    （profiles_insert_own / profiles_update_own 与
--      profiles_update_system_admin 保持不变——写侧本就完备）
--    · 自己那行：侧栏 / 设置页 / 登录后封禁检查 / tool-page 状态检查
--    · System：管理台用户表 / Terminal users·find·whois 等管理命令
--    · 匿名批量读 = 0 行（anon key 拖库面清零）
--    · (select fn()) 单次求值写法（RLS 性能规范）
-- ============================================
drop policy if exists "profiles_select_all" on public.profiles;
create policy "profiles_select_all" on public.profiles
  for select using (
    (select auth.uid()) = id
    or (select public.is_system())
  );

-- 完成！验证方式：
--   ① 登录（用户名 + 密码）→ 应正常进入工作台
--   ② 注册新账号 → 重名/重邮箱预检正常
--   ③ 公开页 /u/?u=<用户名> 与 /n/?id=<uuid> → 正常显示（无 email）
--   ④ anon key 直接 select profiles → 0 行（收紧生效）
--   ⑤ System 登录 → 管理台用户表 / Terminal users 命令正常
-- 配套前端：v0.9.9 的 main/assets/js/app.js、drive/u/index.html、
--           drive/n/index.html
-- ⚠ 两种配对的过渡期现象（上线窗口内）：
--   · 新库 + 老前端：用户名登录报「用户名不存在」（anon 直查被拒），
--     邮箱登录不受影响；上传新前端即恢复
--   · 新前端 + 旧库（没跑本脚本）：登录/注册报「函数不存在」提示，
--     按提示执行本脚本即恢复
--   推荐顺序：先跑本脚本 → 紧接着上传 v0.9.9 前端，窗口最短
