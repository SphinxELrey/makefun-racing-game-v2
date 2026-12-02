// Championship mode: a three-race season with points across races.
//
// The season runs Starlight Circuit, then Harbour Loop, then Starlight
// Circuit again, and every driver in the field scores points from each
// race's finishing position: 10 for the win, 6 for second, 4 for third
// and 2 for fourth. Points accumulate on the championship object, which
// lives on the game for the whole season and is cleared when the season
// ends. The table is sorted by points, then by race wins, then by name,
// so a tie on points is always settled the same way. After the third
// race the leader is the champion.
//
// Nothing here knows about the canvas or the browser: the game awards
// the points when a race is finalised, and the painter reads the table.

import { CIRCUITS, DRIVERS } from './settings.js';

// Points for finishing 1st, 2nd, 3rd and 4th in one race.
export const CHAMPIONSHIP_POINTS = [10, 6, 4, 2];

// The season's circuits, as catalogue indexes: Starlight, Harbour,
// then Starlight again, so the decider runs where the season began.
export const CHAMPIONSHIP_ROUNDS = [0, 1, 0];

export function makeChampionship() {
  const points = {};
  const wins = {};
  for (const driver of DRIVERS) {
    points[driver.id] = 0;
    wins[driver.id] = 0;
  }
  return {
    round: 0,
    points,
    wins,
    racePoints: [],
    champion: null,
  };
}

// The circuit index for the championship's current round.
export function championshipCircuitIndex(champ) {
  return CHAMPIONSHIP_ROUNDS[champ.round] ?? 0;
}

// The name of the circuit the current round runs on.
export function championshipRoundName(champ) {
  return CIRCUITS[championshipCircuitIndex(champ)].name;
}

// The season as a one-line route, for the title screen.
export function championshipRoute() {
  return CHAMPIONSHIP_ROUNDS.map((i) => CIRCUITS[i].name).join('  →  ');
}

// Is this the season's last race? The champion is crowned after it.
export function championshipIsFinalRound(champ) {
  return champ.round >= CHAMPIONSHIP_ROUNDS.length - 1;
}

// The standings table, best first: points, then race wins, then name.
export function championshipStandings(champ) {
  return DRIVERS.map((driver) => ({
    driver,
    points: champ.points[driver.id],
    wins: champ.wins[driver.id],
  })).sort((a, b) =>
    b.points - a.points
    || b.wins - a.wins
    || a.driver.name.localeCompare(b.driver.name));
}

// The driver on top of the table right now.
export function championshipLeader(champ) {
  return championshipStandings(champ)[0].driver;
}

// The season's champion, once crowned — null until the final race.
export function championshipChampion(champ) {
  if (!champ.champion) return null;
  return DRIVERS.find((driver) => driver.id === champ.champion) ?? null;
}

// Score one finished race into the season. `standings` is the race's
// finishing order, each row carrying its car and its place. Returns the
// points each driver earned in this race, keyed by driver id. On the
// final round the champion is named at once.
export function awardChampionshipPoints(champ, standings) {
  const earned = {};
  for (const row of standings) {
    const pts = CHAMPIONSHIP_POINTS[row.place - 1] || 0;
    champ.points[row.car.driver.id] += pts;
    if (row.place === 1) champ.wins[row.car.driver.id] += 1;
    earned[row.car.driver.id] = pts;
  }
  champ.racePoints.push(earned);
  if (championshipIsFinalRound(champ)) {
    champ.champion = championshipLeader(champ).id;
  }
  return earned;
}
