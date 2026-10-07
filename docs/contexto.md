# Contexto do negócio

Atualizado em 05/10/2026. Regra: o que não está na seção "Fatos" é hipótese.

## Fatos (confirmados pela Isabela)

- A Irmãos Lessa faz **transporte de pessoal (fretamento contínuo)**: leva funcionários de empresas clientes de um ponto a outro, sob contrato.
- O diretor (filho do fundador) cuida hoje de **tudo**: operação, manutenção, finanças e contratos.
- O diretor conhece outros empresários de fretamento. Se o projeto der certo, ele será oferecido a eles.
- A Irmãos Lessa é **cliente-piloto**, não molde do produto. O produto nasce **multiempresa**.
- O modelo comercial pretendido é **pagamento recorrente** (assinatura).
- Prioridade da Isabela: 1º construir um produto com receita recorrente; 2º resolver a operação da Irmãos Lessa.
- A Isabela tem acesso à empresa (inclusive nos fins de semana) para acompanhar a operação.

## Ainda não sabemos (perguntas da rodada 1, aguardando o diretor)

1. Tamanho: quantos ônibus, micro-ônibus e vans; motoristas; pessoas no escritório e na oficina; empresas clientes; cidades atendidas; se alguma linha cruza município ou estado.
2. Como é um dia normal: quem monta a escala, como ela é avisada e o que acontece com falta de motorista ou quebra.
3. Ferramentas atuais: caderno, planilha, WhatsApp, algum sistema, contador; se há rastreador (qual empresa); se os motoristas têm celular com internet.
4. Maior dor e um caso recente de prejuízo; se um sistema resolvesse só uma coisa no primeiro mês, qual seria.
5. Como cobra os clientes (fixo, por viagem, por km, por passageiro) e o que os clientes exigem (relatórios, listas de embarque, localização, idade da frota).
6. Contatos de outros empresários de fretamento: que sistema usam e se aceitariam conversar.

Material pedido ao diretor: planilha ou caderno principal, uma escala, um contrato, uma medição/cobrança e uma nota de oficina (com dados sensíveis tapados).

## Hipóteses de domínio (validar)

- **Operação:** contrato → linha → turno → viagem; pontos de embarque; escala de motoristas e veículos; ocorrências; medição mensal para faturamento.
- **Passageiros:** listas por linha e turno; embarque por QR/crachá; link de localização; relatório de ocupação para o cliente.
- **Frota:** documentos com vencimento (CRLV, licenças, vistorias, cronotacógrafo, seguro); idade máxima por contrato; rastreador já existente; consumo km/l; pneus.
- **Manutenção:** preventiva por km/tempo e corretiva; oficina própria ou terceirizada; peças; custo por veículo; KPIs (disponibilidade, MKBF, MTTR, backlog, retrabalho).
- **Motoristas:** CNH e categoria; curso de transporte coletivo; exame toxicológico; jornada e descanso (Lei 13.103/2015); multas e indicação de condutor.
- **Administração:** contas a pagar e a receber; faturamento por contrato; rentabilidade por contrato, linha e veículo; reajustes; certidões exigidas pelos clientes.
- **Regulação:** fretamento intermunicipal (órgão estadual, ex.: DER-MG) e interestadual (ANTT). A confirmar o que se aplica.

## Hipóteses de MVP (a confirmar na reunião com o protótipo)

1. **Escala do dia com conflitos** (substitui papel/planilha + WhatsApp).
2. **Vencimentos e alertas** (evita veículo parado, multa e motorista irregular).
3. **Medição mensal** gerada das viagens (evita perda de receita no fechamento).

Manutenção, app do motorista, portal do cliente e financeiro entram depois, conforme as dores reais.

## Riscos conhecidos

- **Cliente-piloto próximo da desenvolvedora:** o feedback tende a ser gentil demais. Validar com pelo menos 3 a 5 outras empresas antes de generalizar.
- **Concorrente real é planilha + WhatsApp:** grátis e conhecido. Qualquer tela mais trabalhosa que isso será abandonada.
- **Pesquisa de mercado pendente:** ainda não sabemos o que já existe no mercado de software para fretamento.
