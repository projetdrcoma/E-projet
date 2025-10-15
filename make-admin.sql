-- SCRIPT POUR RENDRE UN UTILISATEUR ADMIN
-- À exécuter dans l'éditeur SQL de Supabase

-- Voir tous les utilisateurs actuels
SELECT u.id, u.email, u.created_at, p.role 
FROM auth.users u
LEFT JOIN public.profiles p ON u.id = p.id
ORDER BY u.created_at DESC;

-- Rendre admin l'utilisateur amboarasarobidy2@gmail.com
UPDATE public.profiles 
SET role = 'admin' 
WHERE email = 'amboarasarobidy2@gmail.com';

-- Vérifier que ça a marché
SELECT u.id, u.email, p.role 
FROM auth.users u
JOIN public.profiles p ON u.id = p.id
WHERE u.email = 'amboarasarobidy2@gmail.com';