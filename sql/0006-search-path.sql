-- coti · 0006 : chemin de recherche fixe pour les 3 fonctions qui n'en avaient pas
-- (signalé par l'outil de sécurité de Supabase).
alter function public.exiger(boolean, text) set search_path = public;
alter function public.interdire_modification() set search_path = public;
alter function public.bilan_fige() set search_path = public;
