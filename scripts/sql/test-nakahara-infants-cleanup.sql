-- test-nakahara-infants.sql で作ったテスト用の園児10人・家族・保護者のアカウントを消す（記録・写真の行・連絡も一緒に消える）。
-- Storage に保存した写真のファイルは残るので、気になれば Storage の meal-photos から消す。

delete from auth.users where email like 'nakahara-test%@example.com';
delete from children ch using facilities fa
  where fa.id = ch.facility_id and fa.name like '%武蔵中原%' and ch.labo_child_id like 'TEST-I%';
delete from families f using facilities fa
  where fa.id = f.facility_id and fa.name like '%武蔵中原%' and f.labo_family_id like 'TEST-IF%';
