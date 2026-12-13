-- get_secret() is SECURITY DEFINER and reads decrypted Vault secrets. Postgres
-- grants EXECUTE to PUBLIC by default, so anyone holding the public anon key
-- could read stored API keys. Only the service role (edge functions) needs it.
REVOKE EXECUTE ON FUNCTION public.get_secret(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_secret(text) TO service_role;
