-- coti · 0005 · Stockage des fichiers (pièces jointes des rapports, souvenirs)
-- Deux espaces privés. Les fichiers portent un nom aléatoire : <uuid>.<extension>.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pieces-jointes', 'pieces-jointes', false, 10485760, array['image/jpeg','image/png','image/webp','application/pdf']),
       ('souvenirs', 'souvenirs', false, 52428800, array['image/jpeg','image/png','image/webp','video/mp4'])
on conflict (id) do nothing;

-- Pièce jointe : lisible si le rapport auquel elle est rattachée est lisible.
create policy coti_pj_lecture on storage.objects for select to authenticated
  using (bucket_id = 'pieces-jointes'
         and exists (select 1 from public.pieces_jointes p where p.chemin = name));
create policy coti_pj_envoi on storage.objects for insert to authenticated
  with check (bucket_id = 'pieces-jointes' and public.a_role('secretaire')
              and name ~ '^[0-9a-f-]{36}\.(jpg|jpeg|png|webp|pdf)$');
create policy coti_pj_suppression on storage.objects for delete to authenticated
  using (bucket_id = 'pieces-jointes' and public.a_role('secretaire'));

-- Souvenirs : visibles par tous les membres, ajoutés par le secrétariat.
create policy coti_souvenirs_lecture on storage.objects for select to authenticated
  using (bucket_id = 'souvenirs' and public.moi() is not null);
create policy coti_souvenirs_envoi on storage.objects for insert to authenticated
  with check (bucket_id = 'souvenirs' and public.a_role('secretaire')
              and name ~ '^[0-9a-f-]{36}\.(jpg|jpeg|png|webp|mp4)$');
create policy coti_souvenirs_suppression on storage.objects for delete to authenticated
  using (bucket_id = 'souvenirs' and public.a_role('secretaire'));
