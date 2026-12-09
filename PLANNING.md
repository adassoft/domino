# Planejamento — Portal de Jogos (Gaming Hub)

Visão de evolução do **Dominó Brasil** para um **Portal de Jogos Multiplataforma (Web / PWA)**, rodando em qualquer sistema operacional (Android, iOS, Windows, Mac, Linux) com conta, ranking e salas online unificados.

---

## 1. Arquitetura do Gaming Hub

### 1.1 Identificação do Jogador (Conta / Login)
- ID único por jogador (login com Google, e-mail/senha ou código de conta + token JWT).
- Permite que o usuário jogue no celular ou no PC mantendo o mesmo perfil, avatar, patentes e histórico.

### 1.2 Banco de Dados Centralizado (PostgreSQL / Supabase ou SQLite no Easypanel)
- **`players`**: `id`, `nome`, `avatar`, `xp_global`, `moedas`, `criado_em`.
- **`game_stats`**: `player_id`, `game_id` (ex.: `domino`, `truco`, `uno`, `ludo`), `vitorias`, `derrotas`, `pontos_rank`, `patente`.
- **`matches`**: `id`, `game_id`, `modo`, `vencedor_id`, `pontos`, `criado_em`.

### 1.3 API de Integração (Jogo ↔ Hub)
- `GET /api/me` — carrega perfil, avatar e estatísticas do jogador ao abrir qualquer jogo.
- `POST /api/match-result` — registra vitória/derrota e bônus diretamente pelo servidor do jogo (evita fraude no navegador).
- `GET /api/ranking?game=<id>` — retorna o Ranking Global real com todos os jogadores do Hub.
- Passagem de sessão via token (`?token=...` ou `postMessage`) quando o Hub abrir um jogo.

---

## 2. Infraestrutura Compartilhada (Já Iniciada no Dominó)
- **Web / PWA instalável** (`manifest.webmanifest` + `sw.js`) funcionando em qualquer sistema operacional.
- **Salas Online por Código** (`js/ws-tiny.js`, `js/rooms.js`, `js/net.js`) com reconexão automática e bots completando vagas vazias.
- **Áudio Dinâmico** via Web Audio API (`js/audio.js`) com trilha adaptativa por tensão.
- **Deploy via Docker / Easypanel** (`Dockerfile`, `server.mjs`).

---

## 3. Catálogo Planejado de Jogos

### Cartas & Mesa (Estilo Brasileiro)
- [x] **Dominó Brasil** (1v1, 2v2 Duplas, 3/4 jogadores, Tradicional & Pegar no Monte, Ranking local, Sala Online)
- [x] **Truco (Paulista / Mineiro)** — 1v1 ou 2v2 em duplas, pedidos de truco/seis/nove/doze, vs Bots, PWA e Gaming Hub
- [x] **Uno / Jogo das Cores** — 2 a 6 jogadores para família e amigos, vs Bots, PWA e Gaming Hub
- [x] **Cacheta / Pife (Pif-Paf)** — 2 a 4 jogadores, Pife e Cacheta com Vira, vs Bots, PWA e Gaming Hub
- [x] **Buraco / Tranca** — 2v2 em duplas, canastras, morto, PWA e Gaming Hub

### Tabuleiros Clássicos
- [x] **Ludo** — 2 a 4 jogadores na mesma sala (com bots opcionais), tabuleiro 15x15, PWA e Gaming Hub
- [x] **Damas (regra brasileira) & Xadrez** — 1v1 online com relógio ou vs IA, tabuleiro nobre, pedras 3D, regras, PWA e Gaming Hub
- [x] **Batalha Naval** — 1v1 por turnos com frotas ocultas no servidor, IA tática, PWA e Gaming Hub
- [x] **Ligue 4 (Connect 4) & Jogo da Velha Turbinado** — Connect 4, Velha Infinito (sem empate) e Super Velha 4x4, IA, PWA e Gaming Hub

### Casuais, Física & Quiz (Disputa de Ranking)
- [x] **Sinuca (8-Ball) 2D** — física em Canvas, 1v1 online, IA e integrado ao Gaming Hub
- [x] **Quiz / Perguntas e Respostas em Sala** — estilo gincana em família, até 12 jogadores, integrado ao Gaming Hub
- [x] **Termo / Caça-Palavras / Sudoku** — desafio diário, modo aleatório e ranking por tempo no Gaming Hub
- [x] **Jogo da Memória Multiplayer** — por turnos em sala (2–4 jogadores), vs Bot, PWA e Gaming Hub
