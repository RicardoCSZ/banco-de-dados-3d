# Como funciona um Banco de Dados — Simulação 3D

Aplicação educacional (React + TypeScript + Three.js + Tailwind CSS) para aulas introdutórias de Banco de Dados.

## Acesso online

Publicado via GitHub Pages: https://ricardocsz.github.io/banco-de-dados-3d/

## Executar

```bash
npm install
npm run dev        # http://localhost:5173
```

Build para projetar sem servidor de desenvolvimento:

```bash
npm run build      # gera dist/
npm run preview    # serve o dist/ localmente
```

Depois do `npm install`, tudo roda localmente, sem serviços externos.

## Funcionalidades

- **Cena 3D** com quatro áreas: Usuário → Aplicação → SGBD → Banco de Dados, com pacotes de dados animados viajando entre elas.
- **Cadastro de aluno** (RA, Nome, E-mail, Curso): validação na aplicação, montagem do `INSERT`, validação no SGBD (UNIQUE, FK), gravação animada na tabela ALUNO e confirmação.
- **Tabelas 3D**: ALUNO, CURSO e MATRICULA, com PK/FK marcadas. Clique em uma linha para destacar o registro e os registros relacionados.
- **INSERT / SELECT / UPDATE / DELETE**, cada um com sua animação (varredura linha a linha, busca por índice da PK, valor antigo → novo, exclusão).
- **Relacionamentos**: linhas 3D 1:N, explicação de PK, FK, 1:N e integridade referencial, regra `ON DELETE RESTRICT` / `CASCADE` e testes de violação.
- **Modo Professor**: iniciar, pausar, reiniciar, avançar/voltar etapa, velocidade (0,25x–3x), passo a passo, explicações, SQL, câmera automática e tela cheia.
- **Modo Aluno**: exploração livre.
- Cada etapa mostra **o que o usuário faz**, **o que acontece internamente** e **o comando SQL**, mais uma analogia (restaurante: cliente, garçom, chef, despensa).

## Atalhos

| Tecla | Ação |
|---|---|
| Espaço | Play / pausa |
| → / ← | Avançar / voltar etapa |
| R | Reiniciar |
| + / − | Velocidade |
| E / S / C | Explicações / SQL / câmera automática |
| F | Tela cheia (apresentação) |
| 1–6 | Câmeras |

## Estrutura

```
src/
  types.ts               tipos do domínio (DB, Step, Run…)
  data/initial.ts        dados iniciais das tabelas
  data/docs.ts           textos didáticos (áreas, tabelas, conceitos)
  sim/operations.ts      gera as etapas de cada operação SQL (com validações reais)
  sim/store.ts           estado global + relógio da simulação (play/pausa/velocidade)
  three/SceneController.ts  cena Three.js (zonas, pacotes, tabelas, relacionamentos, câmera)
  three/layout.ts        posições e câmeras
  three/textures.ts      textos/tabelas desenhados em canvas
  components/            interface React (painéis, controles, inspetor)
```

Para incluir uma nova operação, crie uma função `buildX` em `sim/operations.ts` que retorne um `Run` (lista de `Step`). A cena e a interface já sabem animar qualquer etapa (pacotes, destaques, varredura, links).
