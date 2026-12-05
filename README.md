# Veridit

O Veridit registra evidências de conteúdo web. O usuário compra créditos, paga
por PIX ou pelo Mercado Pago e, com um crédito, abre um registro: o sistema
acessa o site num navegador isolado, captura as telas pedidas e calcula o hash
SHA-256 de cada artefato. Ao concluir, o usuário recebe um email com os hashes e
pode baixar o relatório em PDF e o arquivo ZIP do registro.

O sistema é formado por um frontend Next.js, um gateway e cinco serviços NestJS
(acesso, créditos, captura, mídia e notificação), com PostgreSQL, RabbitMQ,
MinIO e Mailpit, todos executados pelo Docker Compose.

## Pré-requisitos

- Docker Engine com o plugin Docker Compose v2 (`docker compose version`).
- Git e OpenSSL, para clonar o repositório e gerar os segredos.
- Acesso à internet, para baixar as imagens e para o navegador de captura abrir
  os sites registrados.
- As portas 3000 (frontend), 4000 (gateway), 8025 e 1025 (Mailpit) livres no
  computador.

## 1. Clonar o repositório

```bash
git clone https://github.com/LucasC-Soares/Veridit---Implementation.git
cd Veridit---Implementation
```

## 2. Configurar o `.env`

A configuração fica no arquivo `.env`, que não é versionado. O modelo é o
`.env.example`:

```bash
cp .env.example .env
```

Troque os valores de exemplo por segredos aleatórios. O comando abaixo gera um
valor hexadecimal de 64 caracteres para cada segredo, sem mostrá-lo no
terminal:

```bash
for name in JWT_SECRET CPF_ENCRYPTION_KEY INTERNAL_SERVICE_TOKEN RABBITMQ_PASSWORD MINIO_ROOT_PASSWORD; do
  sed -i.bak "s|^$name=.*|$name=$(openssl rand -hex 32)|" .env
done
rm .env.bak
```

O formato hexadecimal evita caracteres que precisariam de escape nas URLs de
conexão do RabbitMQ.

### Variáveis do `.env`

| Variável                       | Para que serve                                                                                                                                    | Valor                                                                                       |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `NODE_ENV`                     | Modo de execução dos serviços e do frontend.                                                                                                      | `production`                                                                                |
| `JWT_SECRET`                   | Chave que assina e valida os access tokens no serviço de acesso, no gateway e nos serviços.                                                       | Segredo aleatório com pelo menos 32 caracteres (`openssl rand -hex 32`).                    |
| `AUTHENTICATED_RATE_LIMIT`     | Número de requisições que cada usuário autenticado pode fazer ao gateway a cada 15 minutos. Requisições anônimas têm o limite fixo de 100 por IP. | `1500`                                                                                      |
| `CPF_ENCRYPTION_KEY`           | Chave da qual derivam a cifra AES-GCM e o HMAC do CPF guardado no banco. Trocá-la torna ilegíveis os CPFs já cadastrados.                         | Segredo aleatório (`openssl rand -hex 32`).                                                 |
| `INTERNAL_SERVICE_TOKEN`       | Token que os serviços apresentam nas rotas `/internal/*`, que o gateway não expõe.                                                                | Segredo aleatório (`openssl rand -hex 32`).                                                 |
| `RABBITMQ_USER`                | Usuário do RabbitMQ, usado pelos serviços para publicar e consumir as mensagens.                                                                  | `veridit`                                                                                   |
| `RABBITMQ_PASSWORD`            | Senha desse usuário.                                                                                                                              | Segredo aleatório (`openssl rand -hex 32`).                                                 |
| `MINIO_ROOT_USER`              | Usuário do MinIO, onde ficam as capturas, os relatórios e os ZIPs.                                                                                | `veridit`                                                                                   |
| `MINIO_ROOT_PASSWORD`          | Senha desse usuário.                                                                                                                              | Segredo aleatório com pelo menos 8 caracteres (`openssl rand -hex 32`).                     |
| `EVIDENCE_RETENTION_DAYS`      | Dias em que cada artefato fica protegido contra alteração e remoção no MinIO (retenção do Object Lock).                                           | `1`                                                                                         |
| `MAX_CAPTURE_SESSIONS`         | Sessões de captura abertas ao mesmo tempo no serviço de mídia. Acima do limite, o registro falha e o crédito é estornado.                         | `5`                                                                                         |
| `CAPTURE_SESSION_IDLE_MINUTES` | Minutos sem uso depois dos quais a sessão de captura é encerrada. A sessão também termina após 30 minutos de duração.                             | `5`                                                                                         |
| `MERCADO_PAGO_ACCESS_TOKEN`    | Access token do Mercado Pago. Vazio, o sistema usa o provedor de pagamento simulado.                                                              | Vazio, ou o token de teste da seção [Mercado Pago](#mercado-pago-com-credenciais-de-teste). |
| `MERCADO_PAGO_WEBHOOK_SECRET`  | Assinatura secreta que valida o cabeçalho `x-signature` das notificações do Mercado Pago.                                                         | Vazio, ou a assinatura do painel do Mercado Pago.                                           |
| `PUBLIC_WEBHOOK_BASE_URL`      | Endereço público do gateway, enviado ao Mercado Pago como destino das notificações (`<endereço>/credits/webhooks/mercado-pago`).                  | Vazio, ou uma URL HTTPS pública que encaminhe para a porta 4000.                            |

As portas publicadas no computador podem ser trocadas no mesmo `.env`, se
alguma estiver ocupada: `FRONTEND_PORT`, `GATEWAY_PORT`, `MAILPIT_SMTP_PORT` e
`MAILPIT_UI_PORT`. Ao trocar `FRONTEND_PORT` ou `GATEWAY_PORT`, ajuste também
`FRONTEND_URL` e `NEXT_PUBLIC_API_URL` com o novo endereço.

## 3. Subir o sistema

```bash
docker compose up --build -d
```

A primeira execução constrói as imagens e leva alguns minutos. Na
inicialização, cada serviço aplica as migrações do banco, e o serviço de
créditos cadastra os pacotes Básico, Médio e Premium. Acompanhe até todos os
serviços com healthcheck aparecerem como `healthy`:

```bash
docker compose ps
```

### Endereços

| Endereço              | O que é                                                                                                              |
| --------------------- | -------------------------------------------------------------------------------------------------------------------- |
| http://localhost:3000 | Frontend do Veridit.                                                                                                 |
| http://localhost:4000 | Gateway, entrada única da API. `GET /gateway/health` informa a disponibilidade e `GET /gateway/metrics` as métricas. |
| http://localhost:8025 | Mailpit, caixa de entrada que recebe todos os emails enviados pelo sistema.                                          |

PostgreSQL, RabbitMQ e MinIO ficam só na rede interna do Compose, sem acesso
pela internet, e suas portas (inclusive a do painel do RabbitMQ, 15672) não
ficam acessíveis no computador. Para inspecioná-los, use os próprios
containers:

```bash
docker compose exec postgres psql -U veridit -d veridit
docker compose exec rabbitmq rabbitmqctl list_queues name messages
```

## 4. Roteiro da demonstração

O roteiro usa o provedor de pagamento simulado, ativo enquanto
`MERCADO_PAGO_ACCESS_TOKEN` está vazio.

1. **Cadastro.** Em http://localhost:3000, clique em **Criar conta**. Escolha
   **Usuário comum**, preencha nome, email, senha com pelo menos 8 caracteres e
   um CPF com 11 dígitos, e clique em **Criar conta**. Para o perfil
   **Advogado**, informe também o número da OAB.
2. **Login.** Clique em **Já tenho conta** e entre com o email e a senha
   cadastrados. O painel mostra o saldo de créditos, ainda zero.
3. **Compra.** Clique em **Comprar créditos**, escolha um pacote e clique em
   **Continuar para faturamento**. Preencha os dados de faturamento e clique
   em **Continuar para pagamento**. O CPF do faturamento precisa ter dígitos
   verificadores válidos (para teste, `529.982.247-25`), e o estado é a sigla
   de duas letras, como `PE`.
4. **PIX simulado.** Em **Pix do Veridit**, clique em **Pagar com Pix**. A tela
   mostra o QR Code e o código copia e cola da cobrança simulada. Clique em
   **Simular pagamento aprovado**: a tela de confirmação mostra os créditos
   adicionados e o novo saldo.
5. **Email da compra.** Em http://localhost:8025, abra o email de confirmação
   do pagamento, com o pacote, os créditos e o valor pago.
6. **Registro.** Clique em **Novo registro**, informe o endereço de um site
   público (por exemplo, `https://example.com`) e um título, e clique em
   **Iniciar registro**. Um crédito é debitado e a sessão de captura é aberta.
   Endereços de redes privadas, como `localhost`, são recusados.
7. **Capturas.** A tela mostra a prévia do site. Clique em **Capturar tela**
   uma ou mais vezes; cada captura aparece em **Telas capturadas** com o seu
   hash.
8. **Conclusão.** Clique em **Concluir captura**. A sessão é encerrada e o
   sistema abre os detalhes do registro.
9. **Email do registro.** No Mailpit, abra o email de conclusão da captura,
   com o título, os horários e o hash de cada tela capturada.
10. **Detalhes.** Em **Meus registros**, abra o registro: a tela mostra os
    dados do registro, a sessão de captura e os artefatos com o hash SHA-256.
    O relatório e o ZIP são gerados em segundo plano, e a tela se atualiza
    sozinha quando ficam prontos.
11. **Relatório e ZIP.** Em **Baixar**, clique em **Baixar relatório (PDF)** e
    em **Baixar ZIP**. O ZIP contém as capturas, o relatório, `registro.json`
    e o manifesto `SHA256SUMS.txt`, que pode ser conferido com:

    ```bash
    unzip veridit-registro-<id>.zip -d registro && cd registro && sha256sum -c SHA256SUMS.txt
    ```

    `<id>` é o número do registro, que aparece no nome do arquivo baixado.

Para a recuperação de senha, use **Esqueci minha senha** na tela de login: o
link de redefinição chega no Mailpit.

## Mercado Pago com credenciais de teste

1. No painel de desenvolvedores do Mercado Pago, em **Suas integrações**, crie
   ou abra uma aplicação e copie o **Access Token** das credenciais de teste
   (começa com `TEST-`) para `MERCADO_PAGO_ACCESS_TOKEN`. Com um token de
   teste, o checkout abre a página de sandbox do Mercado Pago.
2. Para receber as notificações de pagamento, exponha a porta 4000 por uma URL
   HTTPS pública (um túnel) e informe essa URL, sem barra no fim, em
   `PUBLIC_WEBHOOK_BASE_URL`. Na configuração de **Webhooks** da aplicação,
   cadastre a mesma URL seguida de `/credits/webhooks/mercado-pago`, assine o
   evento **Pagamentos** e copie a **assinatura secreta** para
   `MERCADO_PAGO_WEBHOOK_SECRET`.
3. Recrie o serviço de créditos para aplicar a configuração:

   ```bash
   docker compose up -d creditos
   ```

Na tela de pagamento, **Pagar com Mercado Pago** abre o checkout, e **Pagar com
Pix** gera a cobrança PIX pelo Mercado Pago. O botão **Simular pagamento
aprovado** deixa de aparecer. Sem `PUBLIC_WEBHOOK_BASE_URL`, os pagamentos são
confirmados pela reconciliação, que consulta as compras pendentes a cada 15
minutos.

## Documentação

- [Requisitos](docs/README.md): requisitos funcionais, atributos de qualidade e
  situação de cada requisito.
- [Arquitetura](docs/ARQUITETURA.md): componentes, telas e táticas.
- [ADRs](docs/adr/README.md): decisões arquiteturais.
- [Implementação](docs/IMPLEMENTATION.md): o que cada requisito entrega, a
  aplicação das ADRs e o mapeamento SOLID.

## Parar e limpar o ambiente

Parar os containers e manter os dados:

```bash
docker compose down
```

Parar os containers e apagar os dados (banco, filas e artefatos). O Mailpit
não tem volume, e os emails se perdem nas duas opções:

```bash
docker compose down -v
```

O RabbitMQ cria o usuário de `RABBITMQ_USER` e `RABBITMQ_PASSWORD` só na
primeira execução e o guarda no volume. Depois de trocar uma dessas variáveis,
apague os dados com `docker compose down -v` antes de subir o sistema de novo.
