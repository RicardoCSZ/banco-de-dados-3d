import type { RelationId, TableName, Zone } from '../types';

export const ZONE_DOCS: Record<Zone, { title: string; icon: string; what: string; example: string; analogy: string }> = {
  usuario: {
    title: 'Usuário',
    icon: '👤',
    what: 'É a pessoa que usa o sistema: digita dados, clica em botões e vê resultados. O usuário não precisa saber SQL nem onde os dados ficam.',
    example: 'A secretária da faculdade cadastrando um novo aluno no sistema acadêmico.',
    analogy: 'O cliente sentado à mesa do restaurante, fazendo o pedido.',
  },
  aplicacao: {
    title: 'Aplicação',
    icon: '🖥️',
    what: 'É o software (site, app, sistema). Recebe o que o usuário fez, confere os dados e traduz o pedido para um comando SQL que o SGBD entende.',
    example: 'O sistema acadêmico web, feito em Java, Python, PHP, Node.js…',
    analogy: 'O garçom: anota o pedido e leva para a cozinha no formato certo.',
  },
  sgbd: {
    title: 'SGBD',
    icon: '🛡️',
    what: 'Sistema Gerenciador de Banco de Dados. Recebe os comandos SQL, verifica permissões e regras, e é o ÚNICO que lê e grava os dados no banco.',
    example: 'MySQL, PostgreSQL, SQL Server, Oracle, SQLite.',
    analogy: 'O chef da cozinha: confere o pedido e controla a despensa.',
  },
  banco: {
    title: 'Banco de Dados',
    icon: '🗄️',
    what: 'É onde as informações ficam guardadas de forma organizada, em tabelas formadas por colunas (campos) e linhas (registros). Os dados continuam lá mesmo se o computador desligar.',
    example: 'As tabelas ALUNO, CURSO e MATRICULA da faculdade.',
    analogy: 'A despensa organizada em prateleiras etiquetadas.',
  },
};

export const TABLE_DOCS: Record<TableName, { title: string; what: string; columns: { name: string; desc: string; tag?: 'PK' | 'FK' }[] }> = {
  ALUNO: {
    title: 'Tabela ALUNO',
    what: 'Guarda um registro (linha) para cada aluno. Cada coluna é uma informação sobre o aluno.',
    columns: [
      { name: 'ID_ALUNO', desc: 'Identificador único, gerado automaticamente', tag: 'PK' },
      { name: 'RA', desc: 'Registro acadêmico (UNIQUE: não repete)' },
      { name: 'NOME', desc: 'Nome completo' },
      { name: 'EMAIL', desc: 'E-mail (UNIQUE)' },
      { name: 'ID_CURSO', desc: 'Aponta para o curso do aluno na tabela CURSO', tag: 'FK' },
    ],
  },
  CURSO: {
    title: 'Tabela CURSO',
    what: 'Guarda os cursos oferecidos. Um curso pode ter vários alunos (relacionamento 1:N).',
    columns: [
      { name: 'ID_CURSO', desc: 'Identificador único do curso', tag: 'PK' },
      { name: 'NOME_CURSO', desc: 'Nome do curso' },
    ],
  },
  MATRICULA: {
    title: 'Tabela MATRICULA',
    what: 'Liga alunos a cursos. Cada linha diz: "o aluno X está matriculado no curso Y". Assim um aluno pode ter várias matrículas.',
    columns: [
      { name: 'ID_MATRICULA', desc: 'Identificador único da matrícula', tag: 'PK' },
      { name: 'ID_ALUNO', desc: 'Aponta para um aluno', tag: 'FK' },
      { name: 'ID_CURSO', desc: 'Aponta para um curso', tag: 'FK' },
    ],
  },
};

export const RELATIONS: Record<RelationId, { from: TableName; fromCol: string; to: TableName; toCol: string; color: string; text: string }> = {
  curso_aluno: {
    from: 'CURSO',
    fromCol: 'ID_CURSO',
    to: 'ALUNO',
    toCol: 'ID_CURSO',
    color: '#c084fc',
    text: 'Um CURSO tem N ALUNOS. Cada aluno aponta para 1 curso.',
  },
  aluno_matricula: {
    from: 'ALUNO',
    fromCol: 'ID_ALUNO',
    to: 'MATRICULA',
    toCol: 'ID_ALUNO',
    color: '#22d3ee',
    text: 'Um ALUNO tem N MATRÍCULAS.',
  },
  curso_matricula: {
    from: 'CURSO',
    fromCol: 'ID_CURSO',
    to: 'MATRICULA',
    toCol: 'ID_CURSO',
    color: '#fbbf24',
    text: 'Um CURSO aparece em N MATRÍCULAS.',
  },
};

export const CONCEPTS: { id: string; title: string; badge: string; text: string; example: string; relation?: RelationId }[] = [
  {
    id: 'pk',
    title: 'Chave Primária (Primary Key)',
    badge: 'PK',
    text: 'Coluna que identifica cada linha de forma ÚNICA. Nunca se repete e nunca fica vazia.',
    example: 'Como o CPF de uma pessoa: não existem duas pessoas com o mesmo CPF. Em ALUNO, a PK é ID_ALUNO.',
  },
  {
    id: 'fk',
    title: 'Chave Estrangeira (Foreign Key)',
    badge: 'FK',
    text: 'Coluna que guarda o valor da chave primária de OUTRA tabela, criando uma ligação entre elas.',
    example: 'ALUNO.ID_CURSO guarda o ID de um curso. Ana tem ID_CURSO = 1 → ela é de "Análise e Desenv. de Sistemas".',
    relation: 'curso_aluno',
  },
  {
    id: '1n',
    title: 'Relacionamento 1:N (um para muitos)',
    badge: '1:N',
    text: 'Um registro de uma tabela se relaciona com VÁRIOS registros de outra.',
    example: 'Um curso tem muitos alunos, mas cada aluno (nesta tabela) tem um curso principal. Uma mãe pode ter vários filhos; cada filho tem uma mãe.',
    relation: 'curso_aluno',
  },
  {
    id: 'ri',
    title: 'Integridade Referencial',
    badge: 'RI',
    text: 'Regra garantida pelo SGBD: uma FK só pode apontar para um registro que EXISTE. Ele impede inserir referências inválidas e apagar registros que ainda têm dependentes.',
    example: 'Não dá para cadastrar um aluno no curso 99 se o curso 99 não existe, nem apagar um curso que ainda tem alunos.',
    relation: 'aluno_matricula',
  },
];

export const LEGEND: { color: string; label: string }[] = [
  { color: '#22d3ee', label: 'Sendo lido / procurado' },
  { color: '#22c55e', label: 'Encontrado / novo' },
  { color: '#f97316', label: 'Valor antigo (UPDATE)' },
  { color: '#ef4444', label: 'Excluído / erro' },
  { color: '#a78bfa', label: 'Registro relacionado' },
  { color: '#facc15', label: 'Selecionado' },
];
