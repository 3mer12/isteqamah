-- ============================================================
-- قاعدة بيانات «متابعة نظافة المبنى» — شغّل هذا الملف مرة واحدة
-- من Supabase ← SQL Editor ← New query ← الصق ← Run
--
-- قبل التشغيل غيّر شيئين في الدالة is_team() أدناه:
--   1) PUT_TEAM_CODE_HERE  ← رمز الفريق السري (لا ترفعه إلى GitHub)
--   2) الدومين isteqamah-team.com ← إن غيّرته، غيّره أيضًا في config.js
-- ============================================================

create or replace function public.is_team() returns boolean
language sql stable as $$
  select lower(coalesce(auth.jwt()->>'email','')) in (
           'hamoud@isteqamah-team.com','abdulrahman@isteqamah-team.com',
           'yahya@isteqamah-team.com','sulaiman@isteqamah-team.com')
     and coalesce(auth.jwt()->'user_metadata'->>'team_code','') = 'PUT_TEAM_CODE_HERE';
$$;

create table if not exists public.tasks(
  id text primary key, owner text not null, zone text, floor text, cleaner text,
  zone_title text, text text not null, ord bigint not null default 0, custom boolean not null default false);
create table if not exists public.checks(
  task_id text not null, day text not null, by_user text, ts bigint,
  primary key (task_id, day));
create table if not exists public.supplies(
  id uuid primary key default gen_random_uuid(), name text not null, note text default '',
  status text not null default 'ok', by_user text, ts bigint default 0, ord bigint default 0);
create table if not exists public.warnings(
  id uuid primary key default gen_random_uuid(), cleaner text not null, date text,
  reason text default '', photos jsonb not null default '[]'::jsonb, by_user text, ts bigint);

alter table public.tasks enable row level security;
alter table public.checks enable row level security;
alter table public.supplies enable row level security;
alter table public.warnings enable row level security;

drop policy if exists team_all on public.tasks;
drop policy if exists team_all on public.checks;
drop policy if exists team_all on public.supplies;
drop policy if exists team_all on public.warnings;
create policy team_all on public.tasks    for all to authenticated using (public.is_team()) with check (public.is_team());
create policy team_all on public.checks   for all to authenticated using (public.is_team()) with check (public.is_team());
create policy team_all on public.supplies for all to authenticated using (public.is_team()) with check (public.is_team());
create policy team_all on public.warnings for all to authenticated using (public.is_team()) with check (public.is_team());

-- التحديث المباشر بين الأربعة
do $$ begin
  begin alter publication supabase_realtime add table public.tasks; exception when others then null; end;
  begin alter publication supabase_realtime add table public.checks; exception when others then null; end;
  begin alter publication supabase_realtime add table public.supplies; exception when others then null; end;
  begin alter publication supabase_realtime add table public.warnings; exception when others then null; end;
end $$;

-- المهام الجاهزة من ملف الـ PDF
insert into public.tasks(id,owner,zone,floor,cleaner,zone_title,text,ord,custom) values
('t_f1_1','hamoud','f1','القبو والأرضي','faris','القبو','تنظيف وترتيب الأثاث',101,false),
('t_f1_2','hamoud','f1','القبو والأرضي','faris','القبو','متابعة النواقص (كلينكس)',102,false),
('t_f1_3','hamoud','f1','القبو والأرضي','faris','القبو','تجهيزه للمناسبات وقت حضورها',103,false),
('t_f1_4','hamoud','f1','القبو والأرضي','faris','القبو','كنس المصليات',104,false),
('t_f1_5','hamoud','f1','القبو والأرضي','faris','القبو','تنظيف والترتيب وإعداد القهوة',105,false),
('t_f1_6','hamoud','f1','القبو والأرضي','faris','القبو','تنظيف الزجاج والطاولات والكراسي والأجهزة',106,false),
('t_f1_7','hamoud','f1','القبو والأرضي','faris','القبو','تنظيف وترتيب المخزن',107,false),
('t_f2_1','hamoud','f2','القبو والأرضي','faris','القبو · استديو الكروما','تنظيف الأرضية والزجاج والترتيب',201,false),
('t_f2_2','hamoud','f2','القبو والأرضي','faris','القبو · استديو الكروما','تنظيف بـ(البروش - الموف والديتول)',202,false),
('t_f2_3','hamoud','f2','القبو والأرضي','faris','القبو · استديو الكروما','تنظيف الأدوات',203,false),
('t_f3_1','abdulrahman','f3','القبو والأرضي','faris','الطابق الأرضي · محل البعد الرقمي · محل البديل','تنظيف بـ(البروش - الموف والديتول)',101,false),
('t_f3_2','abdulrahman','f3','القبو والأرضي','faris','الطابق الأرضي · محل البعد الرقمي · محل البديل','تنظيف الزجاج والطاولات والكراسي والأجهزة',102,false),
('t_f3_3','abdulrahman','f3','القبو والأرضي','faris','الطابق الأرضي · محل البعد الرقمي · محل البديل','إعداد القهوة والشاي والتمر وترتيب الكتب',103,false),
('t_f3_4','abdulrahman','f3','القبو والأرضي','faris','الطابق الأرضي · محل البعد الرقمي · محل البديل','الإرسال والاستقبال من هاتف القناة (كل ما يتعلق بالكتب والقناة)',104,false),
('t_f3_5','abdulrahman','f3','القبو والأرضي','faris','الطابق الأرضي · محل البعد الرقمي · محل البديل','بيع الكتب (إرفاق الإيصال خلف التقرير)',105,false),
('t_f4_1','abdulrahman','f4','القبو والأرضي','faris','غرفة الاجتماعات','تنسيق وقت الاجتماعات',201,false),
('t_f4_2','abdulrahman','f4','القبو والأرضي','faris','غرفة الاجتماعات','تنظيف الزجاج والطاولات والكراسي والأجهزة وكنس الأرضية',202,false),
('t_f4_3','abdulrahman','f4','القبو والأرضي','faris','غرفة الاجتماعات','إعداد القهوة والشاي والماء قبل الاجتماع',203,false),
('t_f5_1','abdulrahman','f5','القبو والأرضي','faris','الممر الخارجي · دورات المياه والدرج','تنظيف بـ(البروش - الموف والديتول)',301,false),
('t_f5_2','abdulrahman','f5','القبو والأرضي','faris','الممر الخارجي · دورات المياه والدرج','متابعة المعطرات والكلينكس والصابون',302,false),
('t_f6_1','yahya','f6','القبو والأرضي','faris','خارج المبنى','نظافة المبنى الخارجي (جميع العمال)',101,false),
('t_f6_2','yahya','f6','القبو والأرضي','faris','خارج المبنى','سقي الأشجار',102,false),
('t_f6_3','yahya','f6','القبو والأرضي','faris','خارج المبنى','متابعة غرفة الكهرباء ومخزن الخشب',103,false),
('t_f6_4','yahya','f6','القبو والأرضي','faris','خارج المبنى','تنظيم المواقف وجولات أمنية ليلًا ونهارًا',104,false),
('t_m1_1','yahya','m1','الأول والثاني','mustafa','الطابق الأول: البعد الرقمي وتقاسيم · الطابق الثاني: مكاتب القناة','تنظيف بـ(البروش - الموف والديتول)',201,false),
('t_m1_2','yahya','m1','الأول والثاني','mustafa','الطابق الأول: البعد الرقمي وتقاسيم · الطابق الثاني: مكاتب القناة','تنظيف الزجاج والطاولات والكراسي والأجهزة',202,false),
('t_m1_3','yahya','m1','الأول والثاني','mustafa','الطابق الأول: البعد الرقمي وتقاسيم · الطابق الثاني: مكاتب القناة','إعداد القهوة والشاي والتمر والكلينكس والماء',203,false),
('t_m1_4','yahya','m1','الأول والثاني','mustafa','الطابق الأول: البعد الرقمي وتقاسيم · الطابق الثاني: مكاتب القناة','تنظيف مخزن المالية بالتنسيق مع المدير',204,false),
('t_m2_1','yahya','m2','الأول والثاني','mustafa','المطبخ · الممر الخارجي · دورات المياه والدرج','تنظيف بـ(البروش - الموف والديتول)',301,false),
('t_m2_2','yahya','m2','الأول والثاني','mustafa','المطبخ · الممر الخارجي · دورات المياه والدرج','تنظيف الأدوات',302,false),
('t_m2_3','yahya','m2','الأول والثاني','mustafa','المطبخ · الممر الخارجي · دورات المياه والدرج','متابعة المعطرات',303,false),
('t_m2_4','yahya','m2','الأول والثاني','mustafa','المطبخ · الممر الخارجي · دورات المياه والدرج','الكلينكس والصابون في دورات المياه',304,false),
('t_z1_1','sulaiman','z1','الثالث والرابع','zaid','الطابق الثالث: المعهد · الطابق الرابع: الاستوديوهات','تنظيف الزجاج والطاولات والكراسي والأجهزة',101,false),
('t_z1_2','sulaiman','z1','الثالث والرابع','zaid','الطابق الثالث: المعهد · الطابق الرابع: الاستوديوهات','متابعة النواقص (كلينكس والمعطرات)',102,false),
('t_z1_3','sulaiman','z1','الثالث والرابع','zaid','الطابق الثالث: المعهد · الطابق الرابع: الاستوديوهات','تنظيف بـ(البروش - الموف والديتول)',103,false),
('t_z1_4','sulaiman','z1','الثالث والرابع','zaid','الطابق الثالث: المعهد · الطابق الرابع: الاستوديوهات','إعداد القهوة والشاي والتمر والكلينكس والماء',104,false),
('t_z1_5','sulaiman','z1','الثالث والرابع','zaid','الطابق الثالث: المعهد · الطابق الرابع: الاستوديوهات','متابعة وتجهيز العشاء (وقت بعض البرامج)',105,false),
('t_z2_1','sulaiman','z2','الثالث والرابع','zaid','دورات المياه والدرج · الممرات الخارجية','تنظيف بـ(البروش - الموف والديتول)',201,false),
('t_z2_2','sulaiman','z2','الثالث والرابع','zaid','دورات المياه والدرج · الممرات الخارجية','متابعة المعطرات والكلينكس والصابون',202,false)
on conflict (id) do nothing;

insert into public.supplies(name,status,ord)
select * from (values
('المناديل','ok',1),
('القهوة','ok',2),
('الأكواب','ok',3)
) v(name,status,ord)
where not exists (select 1 from public.supplies);
