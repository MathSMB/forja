// observabilidade/flags-vencidas.mjs · aviso do painel: feature flags que já deviam ter saído do código.
// Lê o cadastro flags/flags.json, da skill deploy. Sem flags no projeto, não há aviso.
export function flagsVencidas(flags, agora = new Date()) {
  const dia = new Date(agora).toISOString().slice(0, 10);
  const velhas = flags.filter((f) => !f.permanente && typeof f.remover_ate === 'string' && f.remover_ate < dia);
  if (!velhas.length) return [];
  const nomes = velhas.slice(0, 10).map((f) => `${f.nome} (${f.dono}, desde ${f.remover_ate.split('-').reverse().join('/')})`);
  return [`${velhas.length} feature flag(s) vencida(s), para tirar do código: ${nomes.join(', ')}`];
}
