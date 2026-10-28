-- Só o cargo Motorista dirige (demanda 051b). Escala, viagens, linhas, ponto, fadiga, alertas e avisos escolhem,
-- sugerem, contam e cobram documentos só de quem tem o cargo padrão Motorista (V72). Um ponto só para as consultas
-- dos vários módulos: "where movia.dirige(m.cargo_id)". Roda com os direitos de quem chama, então o RLS do cargo
-- vale (cargo de outra empresa: falso).
CREATE FUNCTION movia.dirige(p_cargo uuid)
    RETURNS boolean
    LANGUAGE sql STABLE
    SET search_path = movia, pg_temp
AS $$
    SELECT EXISTS (SELECT 1 FROM movia.cargo c WHERE c.id = p_cargo AND c.padrao = 'motorista')
$$;

-- Para desfazer: DROP FUNCTION movia.dirige(uuid);
