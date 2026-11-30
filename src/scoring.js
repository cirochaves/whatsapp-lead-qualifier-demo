// Regras de pontuação determinísticas: a IA extrai os dados, o código decide a nota.
// Separar as duas coisas deixa a regra de negócio testável e auditável.

const TEAM_SIZE_POINTS = [
  { min: 50, points: 30 },
  { min: 10, points: 20 },
  { min: 2, points: 10 },
  { min: 1, points: 5 },
];

const TIMELINE_POINTS = {
  imediato: 25,
  ate_3_meses: 15,
  ate_6_meses: 8,
  sem_prazo: 0,
};

const DECISION_ROLE_POINTS = {
  decisor: 25,
  influenciador: 12,
  usuario: 5,
};

export const REQUIRED_FIELDS = ['nome', 'empresa', 'cargo', 'tamanho_time', 'interesse', 'prazo'];

export function missingFields(lead) {
  return REQUIRED_FIELDS.filter((field) => lead[field] === undefined || lead[field] === null || lead[field] === '');
}

export function scoreLead(lead) {
  let score = 0;

  const team = Number(lead.tamanho_time);
  if (Number.isFinite(team)) {
    const band = TEAM_SIZE_POINTS.find((b) => team >= b.min);
    score += band ? band.points : 0;
  }

  score += TIMELINE_POINTS[lead.prazo] ?? 0;
  score += DECISION_ROLE_POINTS[lead.papel_decisao] ?? 0;

  if (lead.interesse && lead.interesse !== 'nao_sabe') score += 10;
  if (lead.empresa) score += 10;

  return Math.min(score, 100);
}

export function classify(score, hotThreshold = 70) {
  if (score >= hotThreshold) return 'quente';
  if (score >= 40) return 'morno';
  return 'frio';
}
