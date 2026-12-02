
const definitions = [
  { id:'first', title:'Primeira doação', hint:'Ter uma doação aprovada.', target:1, metric:'donations' },
  { id:'ten', title:'Dez peças aprovadas', hint:'Somar dez peças aprovadas.', target:10, metric:'pieces' },
  { id:'fifty', title:'Cinquenta peças aprovadas', hint:'Somar cinquenta peças aprovadas.', target:50, metric:'pieces' },
  { id:'hundred', title:'Cem peças aprovadas', hint:'Somar cem peças aprovadas.', target:100, metric:'pieces' },
  { id:'campaign', title:'Participação em campanha', hint:'Ter uma doação aprovada em uma campanha.', target:1, metric:'campaigns' },
  { id:'recurring', title:'Doador recorrente', hint:'Ter três doações aprovadas.', target:3, metric:'donations' },
  { id:'reward', title:'Primeiro resgate', hint:'Registrar um resgate de recompensa.', target:1, metric:'redemptions' }
];

export function calculateAchievements(events) {
  const count={donations:0,pieces:0,campaigns:0,redemptions:0};
  const result=definitions.map(item=>({...item,unlockedAt:null}));
  const timeline=events.slice().sort((a,b)=>String(a.date).localeCompare(String(b.date)));
  for(const event of timeline) {
    if(event.kind==='donation') {
      count.donations++;
      count.pieces+=Number(event.pieces);
      if(event.campaign)count.campaigns++;
    } else if(event.kind==='redemption') count.redemptions++;
    for(const badge of result) {
      if(!badge.unlockedAt && count[badge.metric]>=badge.target) badge.unlockedAt=event.date;
    }
  }
  return result.map(badge=>({...badge,progress:Math.min(count[badge.metric],badge.target)}));
}
