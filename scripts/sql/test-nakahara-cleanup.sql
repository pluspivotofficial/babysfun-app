-- test-nakahara.sql で入れたテスト用の園児・家族を消す（その記録・写真の行・連絡も一緒に消える）。
-- 写した献立は消さない。献立を取り込み直すと、その月の分は置き換わる。
-- Storage に保存した写真のファイルは残るので、気になれば Storage の meal-photos から消す。

delete from meal_records where child_id in (
  select ch.id from children ch join facilities fa on fa.id = ch.facility_id
  where fa.name like '%武蔵中原%' and ch.labo_child_id like 'TEST-%');
delete from children ch using facilities fa
  where fa.id = ch.facility_id and fa.name like '%武蔵中原%' and ch.labo_child_id like 'TEST-%';
delete from families f using facilities fa
  where fa.id = f.facility_id and fa.name like '%武蔵中原%' and f.labo_family_id like 'TEST-%';
