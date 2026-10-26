/**
 * Ponto dos motoristas (demanda 047a): as batidas importadas do arquivo AFD do relógio (Portaria 671, registros
 * tipo 7 e 3), ligadas ao motorista pelo CPF, e o espelho do mês com o trabalhado, as extras e as noturnas,
 * calculados na leitura, ao lado das viagens realizadas. O Movia é controle e conferência da jornada, não o ponto
 * oficial. As regras de jornada da empresa saem pela API pública {@link br.com.movia.ponto.RegrasDaJornada}, que as
 * Configurações gravam; o descanso entre jornadas é o mínimo da Fadiga ({@link br.com.movia.fadiga.LimitesDaFadiga}).
 */
package br.com.movia.ponto;
