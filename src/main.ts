import './style.css';
import { SkiFreeGame } from './game/SkiFreeGame';
import { HudController } from './ui/HudController';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;

let hud: HudController;

const game = new SkiFreeGame(canvas, {
  onHudUpdate: (snapshot) => hud?.update(snapshot),
  onCallout: (event) => hud?.pushCallout(event),
  onRunEnd: (snapshot, reason) => hud?.showRunEnd(snapshot, reason),
});

hud = new HudController(game);
game.startLoop();

// Expose lightweight debug handle for automated verification & developer inspection
(window as unknown as { __skifree?: SkiFreeGame }).__skifree = game;
