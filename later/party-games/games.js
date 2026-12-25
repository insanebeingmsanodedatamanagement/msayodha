import { Knockout } from './knockout.js';
import { Trails } from './trails.js';
import { Splat } from './splat.js';

export const GAMES = { knockout: Knockout, trails: Trails, splat: Splat };

export const INFO = {
  knockout: { name: 'Knockout', act: 'Dash', blurb: 'Shove everyone off the floor before it shrinks away.', how: 'Stay on the floor. Dash into people to send them flying.' },
  trails: { name: 'Trails', act: 'Hop', blurb: 'Your line never stops growing. Don’t touch anyone’s.', how: 'Don’t touch a line or a wall. Hop clears one line.' },
  splat: { name: 'Splat', act: 'Burst', blurb: 'Paint the most floor in 40 seconds, over anyone you like.', how: 'Move to paint. Burst covers a big patch and stuns people in it.' },
};
