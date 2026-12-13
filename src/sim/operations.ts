import type {
  Check,
  DB,
  Highlight,
  Link,
  OpKind,
  Packet,
  Run,
  SelectResult,
  Step,
  TableName,
  Zone,
} from '../types';
import { cloneDb, cursoNome } from '../data/initial';

/** Duração base de cada etapa (ms) na velocidade 1x */
const BASE = 3600;
export const MAX_ALUNOS = 12;
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

let runSeq = 0;
let stepSeq = 0;

export const q = (v: string) => `'${v.replace(/'/g, "''")}'`;
const short = (v: string, n = 14) => (v.length > n ? `${v.slice(0, n - 1)}…` : v);
const firstLine = (sql: string) => sql.split('\n')[0];

type StepInput = Partial<Step> & Pick<Step, 'title' | 'zone' | 'user' | 'internal'>;

function step(p: StepInput): Step {
  return {
    id: `s${++stepSeq}`,
    zoneMsg: '',
    view: 'before',
    duration: BASE,
    status: 'info',
    ...p,
  };
}

function mkRun(
  op: OpKind,
  label: string,
  sql: string,
  steps: Step[],
  before: DB,
  after: DB,
  ok: boolean,
  message: string,
  result?: SelectResult,
): Run {
  return { id: ++runSeq, op, label, sql, steps, before, after, ok, message, result };
}

/* ------------------------------------------------------------------ */
/* Blocos de etapas reutilizáveis                                       */
/* ------------------------------------------------------------------ */

function userSend(title: string, user: string, label: string, analogy: string): Step {
  return step({
    title,
    zone: 'usuario',
    zoneMsg: 'Enviando…',
    user,
    internal:
      'A tela (interface) junta o que foi digitado em um "pacote" de dados e envia para a aplicação. Repare: NADA foi gravado ainda.',
    packet: { path: ['usuario', 'aplicacao'], label, color: 'data' },
    analogy,
  });
}

function appBuild(sql: string, internal: string): Step {
  return step({
    title: 'Aplicação prepara o comando SQL',
    zone: 'aplicacao',
    zoneMsg: 'Montando SQL…',
    user: 'Aguarda. Para o usuário foi só um clique, mas o trabalho está começando.',
    internal,
    sql,
    analogy: 'O garçom anota o pedido na comanda, no formato que a cozinha entende.',
  });
}

function appReject(checks: Check[]): Step {
  const fail = checks.find((c) => !c.ok);
  return step({
    title: 'Aplicação recusa os dados',
    zone: 'aplicacao',
    zoneMsg: 'Dados inválidos ✗',
    user: 'Aguarda a resposta…',
    internal: `A própria aplicação conferiu o formulário e encontrou um problema: ${fail?.detail ?? ''} O pedido nem chega ao SGBD.`,
    checks,
    status: 'error',
    analogy: 'O garçom percebe que o pedido está incompleto e nem leva para a cozinha.',
  });
}

function toSgbd(sql: string): Step {
  return step({
    title: 'Comando enviado ao SGBD',
    zone: 'aplicacao',
    camera: 'overview',
    zoneMsg: 'Enviando ao SGBD',
    user: 'Continua aguardando…',
    internal:
      'A aplicação usa uma conexão com o SGBD e envia o comando SQL. A aplicação NÃO mexe direto nos arquivos do banco: quem faz isso é sempre o SGBD.',
    sql,
    packet: { path: ['aplicacao', 'sgbd'], label: firstLine(sql), color: 'sql' },
    analogy: 'O garçom entrega a comanda na cozinha.',
  });
}

function validate(checks: Check[], sql: string, okText?: string): Step {
  const fail = checks.find((c) => !c.ok);
  return step({
    title: fail ? 'SGBD rejeita a solicitação' : 'SGBD valida a solicitação',
    zone: 'sgbd',
    zoneMsg: fail ? 'Erro ✗' : 'Validando ✓',
    user: 'Continua aguardando…',
    internal: fail
      ? `O SGBD encontrou um problema e recusou o comando: ${fail.detail ?? fail.label}`
      : okText ??
        'O SGBD confere a sintaxe do SQL, se o usuário tem permissão e se as regras (restrições) das tabelas serão respeitadas.',
    sql,
    checks,
    status: fail ? 'error' : 'ok',
    duration: BASE * 1.25,
    analogy: 'O chef confere se o pedido faz sentido e se há ingredientes antes de começar a cozinhar.',
  });
}

function toBanco(label: string, internal: string, sql: string): Step {
  return step({
    title: 'SGBD acessa o banco de dados',
    zone: 'sgbd',
    zoneMsg: 'Acessando dados…',
    user: 'Continua aguardando…',
    internal,
    sql,
    packet: { path: ['sgbd', 'banco'], label, color: 'sql' },
    analogy: 'O chef vai até a despensa buscar ou guardar os ingredientes.',
  });
}

function returnPath(from: Zone): Zone[] {
  const order: Zone[] = ['usuario', 'aplicacao', 'sgbd', 'banco'];
  return order.slice(0, order.indexOf(from) + 1).reverse();
}

function giveBack(
  from: Zone,
  label: string,
  color: Packet['color'],
  opts: Partial<Step> & { internal: string },
): Step {
  const isErr = color === 'error';
  return step({
    title: isErr ? 'Mensagem de erro volta ao usuário' : 'Resposta volta ao usuário',
    zone: 'aplicacao',
    camera: 'overview',
    zoneMsg: isErr ? 'Erro!' : 'Respondendo…',
    user: 'A resposta está a caminho da tela.',
    packet: { path: returnPath(from), label, color },
    status: isErr ? 'error' : 'ok',
    analogy: isErr
      ? 'O garçom volta à mesa e explica por que o pedido não pôde ser feito.'
      : 'O garçom traz o pedido pronto até a mesa.',
    ...opts,
  });
}

function done(title: string, user: string, internal: string, ok: boolean, extra: Partial<Step> = {}): Step {
  return step({
    title,
    zone: 'usuario',
    zoneMsg: ok ? 'Concluído ✓' : 'Falhou ✗',
    user,
    internal,
    status: ok ? 'ok' : 'error',
    duration: BASE * 1.1,
    ...extra,
  });
}

const okCheck = (label: string): Check => ({ label, ok: true });

/* ------------------------------------------------------------------ */
/* INSERT                                                               */
/* ------------------------------------------------------------------ */

export interface InsertInput {
  RA: string;
  NOME: string;
  EMAIL: string;
  ID_CURSO: number;
}

export function insertSql(i: InsertInput): string {
  return `INSERT INTO ALUNO (RA, NOME, EMAIL, ID_CURSO)\nVALUES (${q(i.RA.trim())}, ${q(i.NOME.trim())}, ${q(
    i.EMAIL.trim(),
  )}, ${Number.isFinite(i.ID_CURSO) ? i.ID_CURSO : 'NULL'});`;
}

export function buildInsert(db: DB, input: InsertInput): Run {
  const before = cloneDb(db);
  const RA = input.RA.trim();
  const NOME = input.NOME.trim();
  const EMAIL = input.EMAIL.trim();
  const ID_CURSO = input.ID_CURSO;
  const sql = insertSql(input);
  const label = `INSERT · cadastro de ${NOME || 'aluno'}`;
  const steps: Step[] = [];

  steps.push(
    userSend(
      'Usuário clica em CADASTRAR',
      `Preencheu o formulário (RA ${RA || '—'}, ${NOME || '—'}) e clicou em CADASTRAR.`,
      `{ RA: ${RA || '?'}, nome: ${short(NOME || '?', 12)} }`,
      'Como um cliente que faz o pedido ao garçom.',
    ),
  );

  const appChecks: Check[] = [
    {
      label: 'Campos obrigatórios preenchidos',
      ok: Boolean(RA && NOME && EMAIL),
      detail: 'há campos vazios no formulário.',
    },
    { label: 'Formato do e-mail', ok: EMAIL_RE.test(EMAIL), detail: `"${EMAIL}" não parece um e-mail válido.` },
  ];
  if (appChecks.some((c) => !c.ok)) {
    steps.push(appReject(appChecks));
    steps.push(giveBack('aplicacao', 'Dados inválidos', 'error', { internal: 'A aplicação devolve uma mensagem pedindo para corrigir o formulário.' }));
    steps.push(
      done('Usuário vê o aviso na tela', 'Lê o aviso e corrige o formulário.', 'Como o pedido foi barrado na aplicação, o banco de dados nem foi consultado.', false),
    );
    return mkRun('INSERT', label, sql, steps, before, before, false, 'A aplicação encontrou dados inválidos no formulário.');
  }

  steps.push(
    appBuild(
      sql,
      'A aplicação conferiu o formulário e transformou os dados em um comando SQL INSERT — a linguagem que o SGBD entende. Repare que o ID_ALUNO não é enviado: o banco gera sozinho.',
    ),
  );
  steps.push(toSgbd(sql));

  const nextId = db.seq.ALUNO + 1;
  const dbChecks: Check[] = [
    okCheck('Sintaxe do SQL correta'),
    okCheck('Usuário tem permissão de INSERT'),
    { label: 'RA único (UNIQUE)', ok: !db.ALUNO.some((a) => a.RA === RA), detail: `já existe um aluno com RA ${RA}. A coluna RA é UNIQUE: não aceita valores repetidos.` },
    { label: 'E-mail único (UNIQUE)', ok: !db.ALUNO.some((a) => a.EMAIL.toLowerCase() === EMAIL.toLowerCase()), detail: `o e-mail ${EMAIL} já está cadastrado.` },
    {
      label: `Curso ${ID_CURSO} existe (FOREIGN KEY)`,
      ok: db.CURSO.some((c) => c.ID_CURSO === ID_CURSO),
      detail: `não existe curso com ID_CURSO = ${ID_CURSO}. A chave estrangeira impede que um aluno aponte para um curso inexistente (integridade referencial).`,
    },
    { label: `Espaço na simulação (máx. ${MAX_ALUNOS} alunos)`, ok: db.ALUNO.length < MAX_ALUNOS, detail: `a simulação comporta até ${MAX_ALUNOS} alunos. Exclua algum registro ou reinicie o banco.` },
  ];
  steps.push(validate(dbChecks, sql));

  if (dbChecks.some((c) => !c.ok)) {
    const fail = dbChecks.find((c) => !c.ok)!;
    const fkFail = fail.label.includes('FOREIGN');
    steps.push(giveBack('sgbd', fkFail ? 'ERRO: violação de FK' : 'ERRO: valor duplicado', 'error', { internal: `O SGBD devolve um código de erro para a aplicação, que traduz em uma mensagem amigável: ${fail.detail}` }));
    steps.push(done('Usuário vê a mensagem de erro', 'Lê a mensagem de erro na tela.', 'Nenhuma linha foi gravada. O banco continua exatamente como estava — isso é consistência.', false));
    return mkRun('INSERT', label, sql, steps, before, before, false, `O SGBD recusou o INSERT: ${fail.detail}`);
  }

  const after = cloneDb(db);
  after.ALUNO.push({ ID_ALUNO: nextId, RA, NOME, EMAIL, ID_CURSO });
  after.seq.ALUNO = nextId;
  const link: Link[] = [{ from: { table: 'ALUNO', id: nextId }, to: { table: 'CURSO', id: ID_CURSO } }];

  steps.push(
    toBanco(
      'gravar nova linha',
      `Aprovado! O SGBD gera automaticamente o ID_ALUNO = ${nextId} (chave primária com AUTO_INCREMENT) e manda gravar a linha na tabela ALUNO.`,
      sql,
    ),
  );
  steps.push(
    step({
      title: 'Linha gravada na tabela ALUNO',
      zone: 'banco',
      zoneMsg: 'Gravando…',
      view: 'after',
      user: 'Ainda aguardando a confirmação.',
      internal: `Uma nova linha (registro) entrou na tabela ALUNO com ID_ALUNO = ${nextId}. O ID_CURSO = ${ID_CURSO} liga o aluno ao curso "${cursoNome(db, ID_CURSO)}". A gravação é confirmada (COMMIT) e fica salva no disco.`,
      sql,
      highlights: [{ table: 'ALUNO', id: nextId, kind: 'insert' }],
      links: link,
      duration: BASE * 1.3,
      status: 'ok',
      analogy: 'O ingrediente é guardado na prateleira certa da despensa, com etiqueta.',
    }),
  );
  steps.push(
    giveBack('banco', '1 linha inserida ✓', 'ok', {
      view: 'after',
      internal: 'O banco avisa o SGBD, que responde à aplicação: "1 row affected" (1 linha afetada).',
      highlights: [{ table: 'ALUNO', id: nextId, kind: 'new' }],
    }),
  );
  steps.push(
    done(
      'Confirmação na tela do usuário',
      `Vê a mensagem "Aluno ${NOME} cadastrado com sucesso!".`,
      'A aplicação transformou a resposta técnica do SGBD em uma mensagem simples. O dado agora está guardado e pode ser consultado a qualquer momento.',
      true,
      { view: 'after', highlights: [{ table: 'ALUNO', id: nextId, kind: 'new' }], links: link },
    ),
  );
  return mkRun('INSERT', label, sql, steps, before, after, true, `Aluno ${NOME} cadastrado com ID_ALUNO = ${nextId}.`);
}

/* ------------------------------------------------------------------ */
/* SELECT                                                               */
/* ------------------------------------------------------------------ */

export type SelectQuery =
  | { kind: 'all' }
  | { kind: 'pk'; id: number }
  | { kind: 'curso'; idCurso: number }
  | { kind: 'nome'; termo: string }
  | { kind: 'join' };

export function selectSql(qry: SelectQuery): string {
  switch (qry.kind) {
    case 'all':
      return 'SELECT * FROM ALUNO;';
    case 'pk':
      return `SELECT * FROM ALUNO\nWHERE ID_ALUNO = ${qry.id};`;
    case 'curso':
      return `SELECT * FROM ALUNO\nWHERE ID_CURSO = ${qry.idCurso};`;
    case 'nome':
      return `SELECT * FROM ALUNO\nWHERE NOME LIKE ${q(`%${qry.termo.trim()}%`)};`;
    case 'join':
      return 'SELECT A.NOME, C.NOME_CURSO\nFROM ALUNO A\nINNER JOIN CURSO C\n  ON A.ID_CURSO = C.ID_CURSO;';
  }
}

const describeSelect: Record<SelectQuery['kind'], string> = {
  all: 'listar todos os alunos',
  pk: 'buscar um aluno pelo ID',
  curso: 'listar alunos de um curso',
  nome: 'pesquisar alunos pelo nome',
  join: 'listar alunos com o nome do curso',
};

export function buildSelect(db: DB, qry: SelectQuery): Run {
  const before = cloneDb(db);
  const sql = selectSql(qry);
  const steps: Step[] = [];
  const all = db.ALUNO;
  let matches = all;
  if (qry.kind === 'pk') matches = all.filter((a) => a.ID_ALUNO === qry.id);
  if (qry.kind === 'curso') matches = all.filter((a) => a.ID_CURSO === qry.idCurso);
  if (qry.kind === 'nome') {
    const t = qry.termo.trim().toLowerCase();
    matches = all.filter((a) => a.NOME.toLowerCase().includes(t));
  }
  const matchIds = matches.map((a) => a.ID_ALUNO);

  steps.push(
    userSend(
      'Usuário faz uma consulta',
      `Clicou para ${describeSelect[qry.kind]}.`,
      'pedido de consulta',
      'Como perguntar ao garçom: "o que tem de sobremesa hoje?"',
    ),
  );
  steps.push(
    appBuild(
      sql,
      qry.kind === 'join'
        ? 'A aplicação monta um SELECT com INNER JOIN: ele junta ALUNO e CURSO usando a coluna em comum ID_CURSO.'
        : 'A aplicação monta um comando SELECT. O SELECT só LÊ dados: não altera nada no banco.',
    ),
  );
  steps.push(toSgbd(sql));
  steps.push(
    validate(
      [okCheck('Sintaxe do SQL correta'), okCheck('Tabela ALUNO existe'), okCheck('Usuário tem permissão de leitura')],
      sql,
      qry.kind === 'pk'
        ? 'O SGBD valida o comando e percebe que o filtro usa a chave primária. Ela tem um índice, então dá para ir direto ao registro.'
        : 'O SGBD valida o comando e escolhe a melhor forma de executá-lo (o "plano de execução").',
    ),
  );
  steps.push(toBanco('ler tabela ALUNO', 'O SGBD começa a ler a tabela ALUNO no banco de dados.', sql));

  const isPk = qry.kind === 'pk';
  steps.push(
    step({
      title: isPk ? 'Busca direta pela chave primária' : 'SGBD percorre a tabela',
      zone: 'banco',
      zoneMsg: isPk ? 'Usando índice…' : 'Procurando…',
      user: 'Aguarda o resultado.',
      internal: isPk
        ? 'Como ID_ALUNO é chave primária, o SGBD usa um índice (como o índice de um livro) e vai direto ao registro, sem ler todas as linhas.'
        : qry.kind === 'all' || qry.kind === 'join'
          ? 'Sem filtro (WHERE), todas as linhas fazem parte do resultado. O SGBD lê linha por linha.'
          : 'O SGBD compara cada linha com a condição do WHERE. As que atendem (em verde) entram no resultado.',
      sql,
      scan: { table: 'ALUNO', ids: isPk ? matchIds : all.map((a) => a.ID_ALUNO), matches: matchIds },
      duration: isPk ? BASE : BASE + all.length * 320,
      analogy: isPk
        ? 'Como achar uma palavra no dicionário pela ordem alfabética, sem ler página por página.'
        : 'Como procurar um nome numa lista de chamada, de cima para baixo.',
    }),
  );

  let result: SelectResult;
  const finalHl: Highlight[] = matchIds.map((id) => ({ table: 'ALUNO', id, kind: 'match' }));
  let links: Link[] | undefined;

  if (qry.kind === 'join') {
    const cursoIds = [...new Set(matches.map((a) => a.ID_CURSO))];
    links = matches.map((a) => ({ from: { table: 'ALUNO', id: a.ID_ALUNO }, to: { table: 'CURSO', id: a.ID_CURSO } }));
    const joinHl: Highlight[] = [...finalHl, ...cursoIds.map((id) => ({ table: 'CURSO' as TableName, id, kind: 'ref' as const }))];
    steps.push(
      step({
        title: 'Juntando ALUNO com CURSO (JOIN)',
        zone: 'banco',
        camera: 'relacoes',
        zoneMsg: 'Fazendo JOIN…',
        user: 'Aguarda o resultado.',
        internal:
          'Para cada aluno, o SGBD usa o valor de ID_CURSO (chave estrangeira) para encontrar a linha correspondente na tabela CURSO (chave primária). É o relacionamento em ação!',
        sql,
        highlights: joinHl,
        links,
        duration: BASE * 1.4,
        analogy: 'Como cruzar a lista de chamada com a lista de cursos para saber o curso de cada aluno.',
      }),
    );
    finalHl.push(...cursoIds.map((id) => ({ table: 'CURSO' as TableName, id, kind: 'ref' as const })));
    result = {
      columns: ['NOME', 'NOME_CURSO'],
      rows: matches.map((a) => [a.NOME, cursoNome(db, a.ID_CURSO)]),
    };
  } else {
    result = {
      columns: ['ID_ALUNO', 'RA', 'NOME', 'EMAIL', 'ID_CURSO'],
      rows: matches.map((a) => [a.ID_ALUNO, a.RA, a.NOME, a.EMAIL, a.ID_CURSO]),
    };
  }

  const n = matches.length;
  steps.push(
    giveBack('banco', `${n} linha${n === 1 ? '' : 's'} encontrada${n === 1 ? '' : 's'}`, 'result', {
      internal: `O SGBD monta o resultado (${n} linha${n === 1 ? '' : 's'}) e devolve para a aplicação.`,
      highlights: finalHl,
      links,
    }),
  );
  steps.push(
    done(
      'Resultado exibido na tela',
      n ? `Vê ${n} registro${n === 1 ? '' : 's'} na tela.` : 'Vê a mensagem "nenhum aluno encontrado".',
      n
        ? 'A aplicação transforma as linhas recebidas em uma tabela bonita na tela. O banco não foi alterado: SELECT apenas lê.'
        : 'A consulta funcionou, só não havia linhas que atendessem à condição. Resultado vazio não é erro!',
      true,
      { highlights: finalHl, links },
    ),
  );
  return mkRun('SELECT', `SELECT · ${describeSelect[qry.kind]}`, sql, steps, before, before, true, `Consulta concluída: ${n} linha(s) retornada(s).`, result);
}

/* ------------------------------------------------------------------ */
/* UPDATE                                                               */
/* ------------------------------------------------------------------ */

export type UpdField = 'RA' | 'NOME' | 'EMAIL' | 'ID_CURSO';

export function updateSql(id: number, field: UpdField, value: string): string {
  const v = field === 'ID_CURSO' ? String(Number(value) || 0) : q(value.trim());
  return `UPDATE ALUNO\nSET ${field} = ${v}\nWHERE ID_ALUNO = ${id};`;
}

export function buildUpdate(db: DB, id: number, field: UpdField, raw: string): Run {
  const before = cloneDb(db);
  const sql = updateSql(id, field, raw);
  const aluno = db.ALUNO.find((a) => a.ID_ALUNO === id);
  const label = `UPDATE · ${field} do aluno ${id}`;
  const steps: Step[] = [];
  const value = raw.trim();

  steps.push(
    userSend(
      'Usuário edita um cadastro',
      `Alterou o campo ${field} do aluno ${aluno?.NOME ?? id} para "${value}" e clicou em SALVAR.`,
      `{ ${field}: ${short(value, 14)} }`,
      'Como pedir ao garçom para trocar a bebida do pedido.',
    ),
  );

  const appChecks: Check[] = [
    { label: 'Novo valor preenchido', ok: value.length > 0, detail: 'o novo valor está vazio.' },
  ];
  if (field === 'EMAIL') appChecks.push({ label: 'Formato do e-mail', ok: EMAIL_RE.test(value), detail: `"${value}" não parece um e-mail válido.` });
  if (field === 'ID_CURSO') appChecks.push({ label: 'ID_CURSO é número', ok: /^\d+$/.test(value), detail: 'ID_CURSO precisa ser um número inteiro.' });

  if (appChecks.some((c) => !c.ok)) {
    steps.push(appReject(appChecks));
    steps.push(giveBack('aplicacao', 'Dados inválidos', 'error', { internal: 'A aplicação devolve um aviso para o usuário corrigir o valor.' }));
    steps.push(done('Usuário vê o aviso', 'Lê o aviso e corrige o valor.', 'O banco não foi consultado nem alterado.', false));
    return mkRun('UPDATE', label, sql, steps, before, before, false, 'A aplicação recusou o novo valor.');
  }

  steps.push(appBuild(sql, `A aplicação monta um UPDATE. O SET diz O QUE mudar (${field}) e o WHERE diz EM QUAL linha (ID_ALUNO = ${id}). Sem WHERE, TODAS as linhas seriam alteradas!`));
  steps.push(toSgbd(sql));

  const checks: Check[] = [okCheck('Sintaxe do SQL correta'), okCheck('Usuário tem permissão de UPDATE')];
  if (field === 'RA') checks.push({ label: 'RA único (UNIQUE)', ok: !db.ALUNO.some((a) => a.RA === value && a.ID_ALUNO !== id), detail: `outro aluno já usa o RA ${value}.` });
  if (field === 'EMAIL') checks.push({ label: 'E-mail único (UNIQUE)', ok: !db.ALUNO.some((a) => a.EMAIL.toLowerCase() === value.toLowerCase() && a.ID_ALUNO !== id), detail: `o e-mail ${value} já está em uso.` });
  if (field === 'ID_CURSO') checks.push({ label: `Curso ${value} existe (FOREIGN KEY)`, ok: db.CURSO.some((c) => c.ID_CURSO === Number(value)), detail: `não existe curso com ID_CURSO = ${value}. A chave estrangeira não deixa o aluno apontar para um curso inexistente.` });
  steps.push(validate(checks, sql));

  if (checks.some((c) => !c.ok)) {
    const fail = checks.find((c) => !c.ok)!;
    steps.push(giveBack('sgbd', 'ERRO no UPDATE', 'error', { internal: `O SGBD devolve um erro: ${fail.detail}` }));
    steps.push(done('Usuário vê a mensagem de erro', 'Lê a mensagem de erro.', 'Nenhum dado foi alterado. O banco protegeu a consistência das informações.', false));
    return mkRun('UPDATE', label, sql, steps, before, before, false, `O SGBD recusou o UPDATE: ${fail.detail}`);
  }

  steps.push(toBanco('localizar e alterar', 'O SGBD vai até a tabela ALUNO para localizar a linha indicada no WHERE.', sql));
  steps.push(
    step({
      title: 'Localiza o registro pela chave primária',
      zone: 'banco',
      zoneMsg: 'Localizando…',
      user: 'Aguardando…',
      internal: `O WHERE usa ID_ALUNO (chave primária), então o SGBD encontra a linha ${id} diretamente pelo índice.`,
      sql,
      scan: { table: 'ALUNO', ids: aluno ? [id] : [], matches: aluno ? [id] : [] },
      duration: BASE * 0.9,
    }),
  );

  if (!aluno) {
    steps.push(giveBack('banco', '0 linhas afetadas', 'result', { internal: 'Nenhuma linha atende ao WHERE, então nada é alterado.' }));
    steps.push(done('Usuário vê o aviso', 'Vê "registro não encontrado".', 'UPDATE sem linhas correspondentes não é erro: apenas 0 linhas foram afetadas.', true));
    return mkRun('UPDATE', label, sql, steps, before, before, true, 'Nenhuma linha correspondia ao WHERE.');
  }

  const oldVal = String(aluno[field]);
  const after = cloneDb(db);
  const target = after.ALUNO.find((a) => a.ID_ALUNO === id)!;
  if (field === 'ID_CURSO') target.ID_CURSO = Number(value);
  else target[field] = value;
  const links: Link[] | undefined = field === 'ID_CURSO' ? [{ from: { table: 'ALUNO', id }, to: { table: 'CURSO', id: Number(value) } }] : undefined;

  steps.push(
    step({
      title: 'Valor antigo identificado',
      zone: 'banco',
      zoneMsg: 'Valor antigo',
      user: 'Aguardando…',
      internal: `Valor atual de ${field}: "${oldVal}". Ele será substituído. As outras colunas da linha não mudam.`,
      sql,
      highlights: [{ table: 'ALUNO', id, kind: 'old', field }],
      analogy: 'Como apagar a informação antiga de uma ficha a lápis antes de escrever a nova.',
    }),
  );
  steps.push(
    step({
      title: 'Novo valor gravado',
      zone: 'banco',
      zoneMsg: 'Gravando…',
      view: 'after',
      user: 'Aguardando…',
      internal: `${field}: "${oldVal}" → "${value}". A alteração é confirmada (COMMIT). Repare que o ID_ALUNO (chave primária) continua o mesmo.`,
      sql,
      highlights: [{ table: 'ALUNO', id, kind: 'new', field }],
      links,
      status: 'ok',
      duration: BASE * 1.2,
    }),
  );
  steps.push(giveBack('banco', '1 linha alterada ✓', 'ok', { view: 'after', internal: 'O SGBD responde "1 row affected" para a aplicação.', highlights: [{ table: 'ALUNO', id, kind: 'new', field }] }));
  steps.push(
    done('Confirmação na tela', `Vê "Cadastro atualizado com sucesso!".`, 'O registro foi modificado no lugar: continua sendo a mesma linha, só com um valor diferente.', true, {
      view: 'after',
      highlights: [{ table: 'ALUNO', id, kind: 'new', field }],
      links,
    }),
  );
  return mkRun('UPDATE', label, sql, steps, before, after, true, `${field} alterado de "${oldVal}" para "${value}".`);
}

/* ------------------------------------------------------------------ */
/* DELETE                                                               */
/* ------------------------------------------------------------------ */

export type FkPolicy = 'RESTRICT' | 'CASCADE';

export function deleteSql(table: 'ALUNO' | 'CURSO', id: number): string {
  return `DELETE FROM ${table}\nWHERE ${table === 'ALUNO' ? 'ID_ALUNO' : 'ID_CURSO'} = ${id};`;
}

interface Refs {
  direct: Highlight[];
  cascade: Highlight[];
}

function findRefs(db: DB, table: 'ALUNO' | 'CURSO', id: number): Refs {
  if (table === 'ALUNO') {
    const m = db.MATRICULA.filter((x) => x.ID_ALUNO === id).map((x) => ({ table: 'MATRICULA' as TableName, id: x.ID_MATRICULA, kind: 'ref' as const }));
    return { direct: m, cascade: m };
  }
  const alunos = db.ALUNO.filter((a) => a.ID_CURSO === id);
  const alunoIds = new Set(alunos.map((a) => a.ID_ALUNO));
  const direct: Highlight[] = [
    ...alunos.map((a) => ({ table: 'ALUNO' as TableName, id: a.ID_ALUNO, kind: 'ref' as const })),
    ...db.MATRICULA.filter((x) => x.ID_CURSO === id).map((x) => ({ table: 'MATRICULA' as TableName, id: x.ID_MATRICULA, kind: 'ref' as const })),
  ];
  const cascade: Highlight[] = [
    ...alunos.map((a) => ({ table: 'ALUNO' as TableName, id: a.ID_ALUNO, kind: 'ref' as const })),
    ...db.MATRICULA.filter((x) => x.ID_CURSO === id || alunoIds.has(x.ID_ALUNO)).map((x) => ({ table: 'MATRICULA' as TableName, id: x.ID_MATRICULA, kind: 'ref' as const })),
  ];
  return { direct, cascade };
}

function refLinks(db: DB, refs: Highlight[], table: 'ALUNO' | 'CURSO', id: number): Link[] {
  const links: Link[] = [];
  for (const r of refs) {
    if (r.table === 'MATRICULA') {
      const m = db.MATRICULA.find((x) => x.ID_MATRICULA === r.id);
      if (!m) continue;
      if (table === 'ALUNO' || m.ID_CURSO !== id) links.push({ from: { table: 'MATRICULA', id: r.id }, to: { table: 'ALUNO', id: m.ID_ALUNO } });
      else links.push({ from: { table: 'MATRICULA', id: r.id }, to: { table: 'CURSO', id } });
    } else if (r.table === 'ALUNO') {
      links.push({ from: { table: 'ALUNO', id: r.id }, to: { table: 'CURSO', id } });
    }
  }
  return links;
}

export function buildDelete(db: DB, table: 'ALUNO' | 'CURSO', id: number, policy: FkPolicy): Run {
  const before = cloneDb(db);
  const sql = deleteSql(table, id);
  const steps: Step[] = [];
  const row = table === 'ALUNO' ? db.ALUNO.find((a) => a.ID_ALUNO === id) : db.CURSO.find((c) => c.ID_CURSO === id);
  const nome = row ? ('NOME' in row ? row.NOME : row.NOME_CURSO) : `#${id}`;
  const label = `DELETE · ${table === 'ALUNO' ? 'aluno' : 'curso'} ${nome}`;

  steps.push(
    userSend(
      table === 'ALUNO' ? 'Usuário exclui um aluno' : 'Usuário exclui um curso',
      `Clicou em EXCLUIR no registro "${nome}" e confirmou.`,
      `excluir ${table} ${id}`,
      'Como pedir ao garçom para cancelar um item do pedido.',
    ),
  );
  steps.push(appBuild(sql, `A aplicação monta um DELETE. O WHERE é essencial: ele diz qual linha apagar. Um DELETE sem WHERE apagaria a tabela inteira!`));
  steps.push(toSgbd(sql));
  steps.push(validate([okCheck('Sintaxe do SQL correta'), okCheck('Usuário tem permissão de DELETE')], sql));
  steps.push(toBanco('localizar e excluir', `O SGBD vai até a tabela ${table} para localizar a linha.`, sql));
  steps.push(
    step({
      title: 'Localiza o registro pela chave primária',
      zone: 'banco',
      zoneMsg: 'Localizando…',
      user: 'Aguardando…',
      internal: `O SGBD encontra a linha com ${table === 'ALUNO' ? 'ID_ALUNO' : 'ID_CURSO'} = ${id} pelo índice da chave primária.`,
      sql,
      scan: { table, ids: row ? [id] : [], matches: row ? [id] : [] },
      duration: BASE * 0.9,
    }),
  );

  if (!row) {
    steps.push(giveBack('banco', '0 linhas afetadas', 'result', { internal: 'Nenhuma linha atende ao WHERE.' }));
    steps.push(done('Usuário vê o aviso', 'Vê "registro não encontrado".', 'Nada foi excluído.', true));
    return mkRun('DELETE', label, sql, steps, before, before, true, 'Nenhuma linha correspondia ao WHERE.');
  }

  const refs = findRefs(db, table, id);
  const self: Highlight = { table, id, kind: 'delete' };

  if (refs.direct.length && policy === 'RESTRICT') {
    const errHl: Highlight[] = [{ table, id, kind: 'error' }, ...refs.direct.map((r) => ({ ...r, kind: 'error' as const }))];
    steps.push(
      step({
        title: 'Bloqueado pela integridade referencial',
        zone: 'banco',
        camera: 'relacoes',
        zoneMsg: 'Bloqueado ✗',
        user: 'Aguardando…',
        internal: `Existem ${refs.direct.length} registro(s) em outras tabelas que apontam para esta linha (chave estrangeira). Com a regra ON DELETE RESTRICT, o SGBD proíbe a exclusão para não deixar registros "órfãos".`,
        sql,
        highlights: errHl,
        links: refLinks(db, refs.direct, table, id),
        status: 'error',
        duration: BASE * 1.5,
        analogy: 'Não dá para apagar uma turma da escola enquanto ainda houver alunos matriculados nela.',
      }),
    );
    steps.push(giveBack('banco', 'ERRO: violação de FK', 'error', { internal: 'O SGBD devolve o erro de integridade referencial para a aplicação.' }));
    steps.push(
      done(
        'Usuário vê a mensagem de erro',
        'Lê: "Não é possível excluir: existem registros relacionados."',
        'Nada foi apagado. Para excluir, seria preciso remover antes os registros dependentes — ou usar a regra ON DELETE CASCADE (veja a aba Relacionamentos).',
        false,
      ),
    );
    return mkRun('DELETE', label, sql, steps, before, before, false, `Exclusão bloqueada: ${refs.direct.length} registro(s) dependem deste ${table === 'ALUNO' ? 'aluno' : 'curso'} (integridade referencial).`);
  }

  const cascade = policy === 'CASCADE' ? refs.cascade : [];
  const markHl: Highlight[] = [self, ...cascade.map((r) => ({ ...r, kind: 'delete' as const }))];
  const delHl: Highlight[] = markHl.map((h) => ({ ...h, kind: 'deleting' as const }));

  const after = cloneDb(db);
  const del = new Set(markHl.map((h) => `${h.table}:${h.id}`));
  after.ALUNO = after.ALUNO.filter((a) => !del.has(`ALUNO:${a.ID_ALUNO}`));
  after.CURSO = after.CURSO.filter((c) => !del.has(`CURSO:${c.ID_CURSO}`));
  after.MATRICULA = after.MATRICULA.filter((m) => !del.has(`MATRICULA:${m.ID_MATRICULA}`));

  steps.push(
    step({
      title: 'Registro marcado para exclusão',
      zone: 'banco',
      zoneMsg: 'Marcando…',
      user: 'Aguardando…',
      internal: cascade.length
        ? `A linha será removida. Como a regra é ON DELETE CASCADE, os ${cascade.length} registro(s) que dependem dela também serão apagados automaticamente.`
        : 'Nenhuma outra tabela depende desta linha, então ela pode ser removida com segurança.',
      sql,
      highlights: markHl,
      links: cascade.length ? refLinks(db, cascade, table, id) : undefined,
      duration: BASE * 1.1,
    }),
  );
  steps.push(
    step({
      title: 'Registro removido',
      zone: 'banco',
      zoneMsg: 'Excluindo…',
      user: 'Aguardando…',
      internal: 'A linha é apagada da tabela e a exclusão é confirmada (COMMIT). O ID dela não será reaproveitado.',
      sql,
      highlights: delHl,
      status: 'ok',
      duration: BASE * 1.2,
    }),
  );
  const affected = markHl.length;
  steps.push(giveBack('banco', `${affected} linha${affected > 1 ? 's' : ''} excluída${affected > 1 ? 's' : ''} ✓`, 'ok', { view: 'after', internal: `O SGBD responde "${affected} row(s) affected".` }));
  steps.push(done('Confirmação na tela', `Vê "Registro excluído com sucesso!".`, 'O registro não existe mais no banco. Uma consulta SELECT não o encontraria.', true, { view: 'after' }));
  return mkRun('DELETE', label, sql, steps, before, after, true, `${nome} excluído${cascade.length ? ` (com ${cascade.length} registro(s) em cascata)` : ''}.`);
}
