/** Made by the capture script: size of each guide picture, where its numbered pins sit (percent from the left and top), and when each caption of a video starts. */
export interface Pic { w: number; h: number; pins: [number, number][] }
export const PICS: Record<string, Pic> = {
  bet: {"w": 1680, "h": 1163, "pins": []},
  bets: {"w": 1680, "h": 1241, "pins": [[16.1, 13.1], [71.2, 13.1], [7.1, 23.9], [40.1, 23.9], [9.2, 54.5], [50.7, 33.8], [49, 71.6]]},
  field: {"w": 1680, "h": 1569, "pins": []},
  filters: {"w": 800, "h": 1638, "pins": [[12.9, 10.8], [5.2, 28.3], [57.8, 60.7], [50.1, 70.5], [4.5, 93]]},
  key: {"w": 1680, "h": 1356, "pins": [[14.7, 8], [45.8, 3.2], [2.3, 53.4], [32.2, 53.4], [40.5, 26.3], [91.5, 10.8], [87.2, 19.8]]},
  lines: {"w": 1680, "h": 667, "pins": [[18.7, 11], [1.3, 27.6], [23.6, 27.6], [1.4, 61.5], [43, 8.5], [31.2, 72.9]]},
  live: {"w": 1680, "h": 1435, "pins": [[25.8, 34.2], [44.2, 34.2], [13, 40.7], [2, 47.1], [29, 53.2], [1.9, 70], [1.9, 83.8], [73.6, 42]]},
  m1: {"w": 640, "h": 1280, "pins": []},
  m2: {"w": 640, "h": 1280, "pins": []},
  m3: {"w": 640, "h": 1280, "pins": []},
  match: {"w": 1680, "h": 1050, "pins": [[41, 12], [41, 19.9], [57.6, 24.4], [19.1, 42.1], [89.2, 42.1], [41.7, 48.8], [20.9, 62.7]]},
  nav: {"w": 1680, "h": 211, "pins": [[20.3, 17], [30, 17], [16.1, 44.2], [3.2, 74], [82.4, 17], [86.1, 17], [89.8, 17], [93.5, 17]]},
  player: {"w": 1680, "h": 1377, "pins": [[2, 1.7], [30.3, 19.5], [23.2, 23.8], [32.8, 23.8], [23.2, 28.2], [33.7, 31.9], [41.6, 38.4], [53.4, 47], [23.4, 58.6], [75.2, 51], [74.8, 57.4], [74.6, 85.2]]},
  props: {"w": 1680, "h": 747, "pins": [[14.9, 3.4], [38.9, 3.3], [66.2, 3.3], [74.4, 3.3], [1.7, 11.5], [1.7, 19.4], [20.2, 44.5], [31.5, 45.8], [47.9, 45], [56.8, 44], [75.2, 45], [95.4, 44]]},
  slip: {"w": 800, "h": 1562, "pins": [[50.1, 11], [5.2, 16.6], [68.1, 23.5], [4.5, 32.3], [66, 32.3], [4.5, 79], [4.5, 87.1]]},
  stadium: {"w": 1680, "h": 1190, "pins": []},
  weather: {"w": 1680, "h": 982, "pins": []},
  zones: {"w": 1680, "h": 1106, "pins": [[12.5, 16.8], [38.4, 3.9], [90.3, 34.6], [92.3, 45.4], [51.4, 73]]},
};
export const CLIPS: Record<string, { len: number; steps: [number, string][] }> = {
  bets: {"len": 11.7, "steps": [[0.1, "Open bets, with live progress while games are on"], [1.5, "Settled bets are marked won or lost for you"], [4.2, "Profit and loss, day by day"], [6.8, "Tap a day to see its bets"]]},
  injury: {"len": 7.4, "steps": [[0.1, "Who is hurt on both teams, and when they may be back"], [1.9, "Tap the number beside a name"], [3.7, "Now the page only counts games without that player"]]},
  line: {"len": 15.3, "steps": [[0.1, "Each bar is one game. Green cleared the line"], [1.7, "Raise or lower the line. Every number on the page follows"], [6.7, "Pick how many games to look at"], [9.1, "Tap a filter to see only games like that"], [11.7, "Switch the stat with one tap"]]},
  live: {"len": 11.6, "steps": [[0.1, "Score, pace and who is covering, at the top"], [2.2, "Who is on court now, and the bench"], [4.6, "The lead minute by minute. Point at it for the score"], [7.1, "Props in play shows how close each player is"]]},
  props: {"len": 14.3, "steps": [[0.1, "Every prop with a price, best last 10 games first"], [1.3, "Tap quick filters. They stack, and the count shows what is left"], [5.5, "Open any group for finer choices"], [8.1, "Cross out a filter to take it off"], [10.1, "Tap a row to open that player"]]},
  slip: {"len": 15.1, "steps": [[0.1, "Tap any price to add it to your slip"], [4.1, "Open the slip"], [6.2, "Type a wager or tap an amount"], [8.2, "Switch to Parlay to join them into one bet"], [10.7, "Track it. The site grades it for you when the games end"]]},
  zones: {"len": 14.9, "steps": [[0.1, "Where the player shoots, and how the opponent defends each spot"], [1.7, "Tap a zone for its full numbers"], [10, "Pick Assists as the stat, and the zones turn into assist zones"]]},
};
