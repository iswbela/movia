/**
 * Fadiga dos motoristas (demanda 045): os eventos da câmera da cabine e da telemetria do ônibus (cochilo, celular,
 * bocejo e freada), com os vídeos e a série de velocidade e posição, recebidos do fornecedor por uma API com chave
 * própria; e o descanso curto, calculado na leitura pelos horários previstos das viagens
 * ({@link br.com.movia.viagens.ViagensDaEmpresa}). O mínimo de descanso da empresa sai pela API pública
 * {@link br.com.movia.fadiga.LimitesDaFadiga}.
 */
package br.com.movia.fadiga;
