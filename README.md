# Divisão de Gastos

Aplicativo web instalável (PWA) para dividir o valor de uma festa, viagem ou churrasco entre grupos de pessoas.
Funciona em Android e iPhone, sem loja de apps. Depois da primeira abertura, funciona **sem internet**.

## Como usar
1. **Festa**: informe o nome, o valor total a dividir e a duração em dias.
2. **Grupos**: cada grupo (família, casal ou uma pessoa) informa quantas pessoas pagam **inteira**,
   quantas pagam **meia** (metade do valor, ex.: crianças) e quantos dias ficam.
3. **Valor fixo ou gasto adiantado** (opcional, dentro de cada grupo):
   - **Valor fixo do grupo**: o grupo paga só esse valor e fica fora da divisão; o restante é dividido entre os demais.
   - **Já gastou para a festa**: o que o grupo comprou (ex.: bebida) é descontado do que ele paga.
     Se gastou mais que a sua parte, aparece quanto tem a receber.
     O valor total da festa precisa incluir esses gastos.
4. O resultado aparece na hora: valor por pessoa, quanto cada grupo paga ou recebe, e quanto já foi recebido.
   Marque cada grupo como **pago** ou **reembolsado**.
5. Envie o resumo pelo **WhatsApp** ou toque em **Copiar resumo**.

## Regra de cálculo
- Cada inteira vale 1 cota por dia; cada meia vale ½ cota por dia.
- Valor da cota = (total − valores fixos) ÷ soma das cotas.
- Cada pessoa paga cota × dias (× ½ se meia), com os centavos **sempre arredondados para cima**.
  Por isso a soma pode passar alguns centavos do total; o app mostra a diferença.
- Do que o grupo deve, desconta-se o que ele já gastou.

## Histórico
- **Salvar no histórico** guarda a festa no aparelho. Na tela **Histórico**: abrir, duplicar ou excluir (com desfazer).
- A festa aberta é salva automaticamente: fechar ou recarregar a página não perde nada.
- **Nova festa** começa do zero (pede confirmação se houver alterações não salvas).

## Publicar
Qualquer hospedagem estática serve: GitHub Pages, Netlify, Cloudflare Pages.
Envie a pasta inteira. No celular, abra o endereço e use "Adicionar à tela inicial"/"Instalar app".

Teste local no computador: `python3 -m http.server 8000` dentro da pasta e abra http://localhost:8000

Ao publicar uma nova versão, aumente o número de `CACHE` em `sw.js` para os aparelhos baixarem os arquivos novos.

## Arquivos
- `index.html`, `style.css`, `app.js`: interface e cálculo
- `sw.js`, `manifest.webmanifest`: instalação e modo off-line
- `icons/`: ícones do app
- `vendor/qrcode/`: gerador de QR Code (qrcode-generator, licença MIT)
