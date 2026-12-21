import './style.css';
import { SkiFreeGame } from './game/SkiFreeGame';
import { HudController } from './ui/HudController';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;

let hud: HudController;

const game = new SkiFreeGame(canvas, {
  onHudUpdate: (snapshot) => hud?.update(snapshot),
  onRunEnd: (snapshot, reason) => hud?.showRunEnd(snapshot, reason),
});

hud = new HudController(game);
hud.update(game.buildSnapshot());
game.startLoop();

(window as unknown as { __skifree?: SkiFreeGame }).__skifree = game;
