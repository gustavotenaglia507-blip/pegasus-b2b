create table empresa (
  id integer primary key check (id = 1),
  nome text not null,
  exemplo integer not null default 0,
  cadencia text not null,
  criada_em text not null
);
create table cargos (
  id integer primary key,
  nome text not null unique collate nocase,
  -- 1 manda em todos; quanto maior o número, mais perto da ponta
  nivel integer not null check (nivel between 1 and 9),
  alcance text not null check (alcance in ('proprio','equipe','empresa')),
  gere_pessoas integer not null default 0,
  publica_avisos integer not null default 0,
  distribui_leads integer not null default 0
);
create table pessoas (
  id integer primary key,
  nome text not null,
  email text not null unique collate nocase,
  senha text,
  provisoria integer not null default 0,
  cargo_id integer not null references cargos(id),
  gestor_id integer references pessoas(id),
  telefone text not null default '',
  meta integer not null default 0,
  meta_dia integer not null default 15,
  ativo integer not null default 1,
  entrou_em text not null
);
create index pessoas_gestor on pessoas(gestor_id);
create table sessoes (
  token text primary key,
  pessoa_id integer not null references pessoas(id) on delete cascade,
  expira_em text not null
);
create table leads (
  id integer primary key,
  empresa text not null,
  cnpj text unique,
  segmento text not null default '',
  porte text not null default '',
  cidade text not null default '',
  uf text not null default '',
  endereco text not null default '',
  telefone text not null default '',
  telefone2 text not null default '',
  email text not null default '',
  site text not null default '',
  contato text not null default '',
  contato_cargo text not null default '',
  origem text not null default 'Cadastro',
  etapa text not null default 'novo' check (etapa in ('novo','contato','qualificado','negocio','descartado')),
  dono_id integer references pessoas(id),
  passo integer not null default 0,
  proximo_em text,
  combinado integer not null default 0,
  motivo text not null default '',
  nota text not null default '',
  criado_em text not null,
  mexido_em text not null
);
create index leads_dono on leads(dono_id, etapa, proximo_em);
create table negocios (
  id integer primary key,
  lead_id integer not null references leads(id) on delete cascade,
  titulo text not null default '',
  valor integer not null default 0,
  etapa text not null default 'diagnostico' check (etapa in ('diagnostico','proposta','negociacao','fechamento')),
  situacao text not null default 'aberto' check (situacao in ('aberto','ganho','perdido')),
  dono_id integer not null references pessoas(id),
  previsao text not null,
  proximo text not null default '',
  motivo text not null default '',
  criado_em text not null,
  mexido_em text not null,
  fechado_em text
);
create index negocios_dono on negocios(dono_id, situacao, fechado_em);
create table atividades (
  id integer primary key,
  pessoa_id integer not null references pessoas(id),
  lead_id integer references leads(id) on delete set null,
  negocio_id integer references negocios(id) on delete set null,
  tipo text not null,
  resultado text not null default '',
  texto text not null default '',
  pontos integer not null default 0,
  ref text,
  em text not null
);
create index atividades_pessoa on atividades(pessoa_id, em);
create index atividades_lead on atividades(lead_id, em);
create index atividades_negocio on atividades(negocio_id, em);
create unique index atividades_ref on atividades(pessoa_id, ref) where ref is not null;
create table avisos (
  id integer primary key,
  titulo text not null,
  texto text not null default '',
  autor_id integer not null references pessoas(id),
  publico text not null check (publico in ('todos','equipe','cargo','pessoas','eu')),
  alvo text not null default '[]',
  repete text not null default 'nunca' check (repete in ('nunca','uteis','semanal','mensal')),
  primeira_em text not null,
  proxima_em text,
  confirma integer not null default 0,
  situacao text not null default 'agendado' check (situacao in ('agendado','pausado','encerrado')),
  criado_em text not null
);
create index avisos_proxima on avisos(situacao, proxima_em);
create table entregas (
  id integer primary key,
  aviso_id integer not null references avisos(id) on delete cascade,
  pessoa_id integer not null references pessoas(id),
  titulo text not null,
  texto text not null,
  em text not null,
  lido_em text
);
create index entregas_pessoa on entregas(pessoa_id, lido_em);
create index entregas_aviso on entregas(aviso_id, em);
create table missoes (
  id integer primary key,
  titulo text not null,
  metrica text not null,
  alvo integer not null,
  premio integer not null,
  de text not null,
  ate text not null,
  -- null vale para todos; senão, para a equipe desta pessoa
  equipe_de integer references pessoas(id),
  autor_id integer not null references pessoas(id)
);
create table conquistas (
  pessoa_id integer not null references pessoas(id),
  chave text not null,
  em text not null,
  primary key (pessoa_id, chave)
);
create table historico (
  id integer primary key,
  em text not null,
  pessoa_id integer references pessoas(id),
  texto text not null
);
