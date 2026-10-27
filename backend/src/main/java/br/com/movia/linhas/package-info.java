/**
 * Linhas e pontos de embarque, com a escala padrão de cada linha por turno (demanda 014b). Uma linha
 * pertence a um contrato ({@code contratos}); a escala padrão liga a linha e o turno a um veículo e a
 * um motorista. Outros módulos usam a API pública {@link br.com.movia.linhas.LinhasDaEmpresa}.
 *
 * <p>Com a 014d, a linha se cria, edita, desativa e reativa, com os pontos, os turnos, os horários e o
 * histórico, e o módulo entrega o molde de viagens do dia ({@link br.com.movia.linhas.LinhasDaEmpresa#moldeDoDia}).
 * Os passageiros de um ponto ou turno vêm da API pública dos passageiros; as viagens já marcadas e os
 * impedimentos de hoje vêm de quem implementa {@link br.com.movia.linhas.ViagensMarcadasDasLinhas}
 * ({@code viagens}) e {@link br.com.movia.linhas.AvisosDaEscalaPadrao} ({@code escala}), que já dependem
 * deste módulo.
 */
package br.com.movia.linhas;
