# Vitrine iPhone — site + painel + estoque automático

Site público para o link da bio do Instagram, com painel administrativo protegido por senha.
Tudo (produtos, preços, estoque, fotos, dados da loja) fica em um **banco de dados SQLite** e é editado pelo painel.
Não existe nenhum produto fixo no código.

---

## 1. Ver funcionando no seu computador (opcional, 3 minutos)

Precisa do [Node.js 22 ou mais novo](https://nodejs.org) instalado.

```bash
cd loja-iphone
npm run demo     # opcional: carrega produtos de EXEMPLO para você ver o site cheio
npm start
```

- Site: http://localhost:3000
- Painel: http://localhost:3000/admin
- A **senha inicial aparece no terminal** na primeira vez que o servidor liga. Anote e troque no painel (aba **Conta**).

Para começar do zero depois da demonstração, apague a pasta `data/` e rode `npm start` de novo.

---

## 2. Colocar o site no ar (passo a passo)

O site precisa de um servidor que fique ligado e de um **disco que não apaga** (é onde ficam o banco e as fotos).
Hospedagens "grátis" que apagam o disco a cada reinício **não servem**: você perderia os produtos.

O projeto já vem com `Dockerfile`, então funciona em qualquer hospedagem que rode Docker. Exemplo com a **Railway** (os passos são parecidos na Render e na Fly.io):

### Passo 1: Subir o código para o GitHub
1. Crie uma conta em github.com e um repositório **privado** novo.
2. Envie a pasta `loja-iphone` para ele (botão "uploading an existing file", arrastando os arquivos).
   A pasta `data/` e arquivos `.db` **não** devem ser enviados (já estão no `.gitignore`).

### Passo 2: Criar o serviço
1. Em railway.com, entre com o GitHub, clique em **New Project → Deploy from GitHub repo** e escolha o repositório.
2. A Railway detecta o `Dockerfile` sozinha e começa a construir.

### Passo 3: Criar o disco permanente (OBRIGATÓRIO)
1. No serviço, abra **Settings → Volumes → Add Volume**.
2. Em **Mount path**, digite exatamente: `/data`

### Passo 4: Definir a senha do painel
1. Abra **Variables** e crie:
   - `ADMIN_PASSWORD` = uma senha forte (mínimo 8 caracteres)
   - `DATA_DIR` = `/data`
2. Salve. O serviço reinicia sozinho.

### Passo 5: Gerar o endereço
1. Em **Settings → Networking → Generate Domain**.
2. Abra o endereço gerado: seu site está no ar. O painel é esse mesmo endereço + `/admin`.

### Passo 6 (recomendado): Domínio próprio
1. Compre um domínio (ex: `sualoja.com.br`) no Registro.br ou similar.
2. Na hospedagem, em **Networking → Custom Domain**, adicione o domínio e copie o registro DNS que ela mostrar.
3. No site onde comprou o domínio, cadastre esse registro DNS. Pode levar de minutos a algumas horas.
4. No painel, aba **Loja → Google (SEO) → Endereço do site**, coloque `https://www.sualoja.com.br`.

### Passo 7: Colocar na bio do Instagram
Abra o painel, na tela **Início** toque em **Copiar** (link do site) e cole em *Editar perfil → Links* no Instagram.

> **Custo:** hospedagens com disco permanente normalmente cobram uma mensalidade pequena (confira o valor atual no site da hospedagem). O banco é um arquivo só, então o plano mais básico costuma bastar.

Se preferir um servidor próprio (VPS), basta Node 22+, `npm start` e um proxy como Caddy/Nginx com HTTPS. A pasta de dados é definida por `DATA_DIR`.

---

## 3. Como usar o painel pelo celular

Acesse `seusite.com.br/admin` e entre com a senha. Dica: no celular, toque em *Compartilhar → Adicionar à Tela de Início* para ter o painel como um aplicativo.

**Primeiro acesso (faça nesta ordem):**
1. Aba **Conta** → troque a senha.
2. Aba **Loja** → envie a logo (arquivo `assets/logo-vg-iphone-store.jpg`, que veio no projeto), preencha nome, **WhatsApp**, Instagram, endereço, horário e logo → **Salvar alterações**.
   (Sem WhatsApp cadastrado, os botões "Tenho interesse" não aparecem.)
3. Aba **iPhones** → **Novo**.

**Cadastrar um iPhone:** toque em **Novo**, tire ou escolha as fotos (são reduzidas automaticamente no celular para o site abrir rápido), preencha modelo, capacidade, cor, estado (novo/seminovo e bateria), preço e **quantidade em estoque**, depois **Cadastrar**. Já aparece no site.

**Quando vender:** na lista, toque em **Vendi 1**. Quando chegar a zero, o site mostra **ESGOTADO** sozinho (faixa, foto apagada, vai para o fim da lista, botão vira "Quero ser avisado").
**Chegou mais aparelho:** toque em **+**. Volta a ficar disponível na hora.
**Outras ações** (botão **•••**): duplicar (ótimo para o mesmo modelo em outra cor), marcar esgotado manualmente, excluir.

**Esgotados continuam aparecendo?** Aba **Loja → Catálogo → Produtos esgotados**: "Continuam aparecendo" ou "Somem do site".

**Preço e parcelamento:** informe o preço à vista. As parcelas usam o padrão da loja (aba **Loja → Catálogo**: nº de parcelas e % de acréscimo do cartão; 0% mostra "sem juros"). Em cada produto você pode trocar o nº de parcelas ou informar o total parcelado. Para mostrar desconto, preencha **Preço antigo**.

**Acessórios:** aba **Acessórios** → **Novo**, escolha a categoria (capinhas, películas, carregadores, cabos, fones, fontes, outros). Funciona igual aos iPhones, com estoque e esgotado.

**Destaques:** em cada produto, ligue *Destaque*, *Novidade* ou *Mais vendido* para ele aparecer nas seções do topo. Produtos recém-cadastrados ganham a etiqueta "Novidade" por alguns dias (configurável).

**Aviso no topo:** aba **Loja → Avisos** (promoções, horário especial).

Qualquer alteração aparece **na hora** no site. Quem está com o site aberto vê a atualização em até ~25 segundos, sem recarregar.

---

## 4. Segurança e backup

- A senha é guardada com hash (scrypt). O login bloqueia tentativas repetidas e a sessão expira em 30 dias.
- Trocar a senha desconecta todos os outros aparelhos.
- **Esqueceu a senha?** Na hospedagem, crie a variável `ADMIN_PASSWORD_RESET` com uma senha nova, reinicie, entre no painel e **apague** a variável.
- **Backup:** painel → **Conta → Baixar backup agora** (um arquivo com tudo, inclusive fotos). Faça de vez em quando. Para voltar, use **Restaurar de um backup**.

---

## 5. Para quem for mexer no código

| Pasta/arquivo | O que é |
|---|---|
| `server.js` | Servidor, login, API pública e do painel |
| `lib/db.js`, `lib/validate.js` | Banco SQLite, regras de estoque, validação |
| `public/` | Site (`index.html`, `site.css`, `site.js`) e painel (`admin/`) |
| `test/app.test.js` | 16 testes do servidor: `npm test` |
| `test/e2e.js` | 31 verificações em navegador real (precisa de Playwright): `node test/e2e.js` |

Variáveis: `PORT` (padrão 3000), `DATA_DIR` (padrão `./data`), `ADMIN_PASSWORD` (senha inicial), `ADMIN_PASSWORD_RESET`.
Sem dependências para instalar (usa o SQLite embutido no Node 22+).
