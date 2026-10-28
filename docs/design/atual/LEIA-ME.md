# Design atual (editor de design, projeto Sistema)

Cópia das telas do projeto do sistema no editor de design, baixada em 10/10/2026. **É a referência visual do produto (ADR-011)** e substitui `../prototipo/`, que tem versões antigas.

- As páginas `.dc.html` dependem de `support.js`. O `image-slot.js` (espaços de imagem do Início e da ficha do ônibus) ficou de fora; sem ele, essas imagens não aparecem. Abra no navegador a partir desta pasta.
- As imagens `assets/lessa.png` e `assets/onibus-lessa.png` não vieram: o download corta arquivos acima de 256 KB. Exporte-as do editor de design para `assets/` se precisar delas.
- **Tipografia e cor:** o design usa Manrope e vermelhos próximos de #e23a2b; no produto valem **Poppins** e a paleta da marca Movia (#E11D2E, hover #C8152A), pela ADR-011. Layout, estrutura, espaçamentos, cantos, sombras e textos vêm do design.
- Os nomes "Trajeto" e "Reiniciar demo" que aparecem nas páginas são do protótipo; no produto o nome é Movia e não há demo para reiniciar.

| Tela do produto | Arquivo de referência |
|---|---|
| Início | `Home v2.dc.html` (o `Painel v2.dc.html` é a versão antiga) |
| Escala do dia | `Escala.dc.html` |
| Viagens | `Viagens.dc.html` (versão 1a) e `Viagens 1b.dc.html` |
| Mapa | `Mapa.html` |
| Alertas | `Alertas.dc.html` (1a, cartões) e `Alertas 1b.dc.html` (1b, tabela) |
| Avisar um problema | `AvisarProblema.dc.html` |
| Ônibus | `Cadastros-Onibus.dc.html` |
| Motoristas, Clientes e linhas | `Cadastros-Motoristas.dc.html`, `Cadastros-Clientes.dc.html` (ainda só um aviso: sem desenho) |
| Financeiro | `Financeiro.dc.html` (tela única "Como está o dinheiro") |
| Relatórios | `Relatorios.dc.html` |
| Configurações (056) | `Configuracoes.html`: proposta **feita pelo dev**, não veio do editor de design (computador e celular, seção sem mudança, com mudança não salva, com erro de campo, salva, o 409, a pergunta ao sair, a Jornada em grupos e o Histórico). Página estática, abre sem o sistema |
| Fadiga (045c) | `Fadiga.dc.html` (lista), `Fadiga-freada.dc.html`, `Fadiga-cochilo.dc.html` e `Fadiga-descanso.dc.html` (detalhes), `Fadiga-celular.dc.html` e `Fadiga-celular-freada.dc.html` (celular). Baixadas em 21/10/2026, já em Poppins e na paleta Movia. O logo vem de um endereço do editor e não aparece fora dele; os vídeos e o mapa são desenhos de exemplo |
| Medições (fluxo 4), Fluxo 2, área do motorista | `Fluxo4.dc.html`, `Fluxo2.dc.html`, `Motorista.dc.html` (estilo antigo, só como referência de comportamento) |
| Guia visual antigo | `Trajeto.dc.html` (estilo antigo) |
