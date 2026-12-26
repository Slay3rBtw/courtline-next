/** Everything the How to use page says. The page, its search and its contents list all read from here. */
export type Item = [name: string, text: string];
export type Block =
  | { pic: string; alt: string; pins?: Item[]; cap?: string; tall?: true }
  | { clip: string; t: string; text: string }
  | { t: string; list: Item[] }
  | { tip: string }
  | { own: 'phones' | 'looks' | 'pages' | 'words' | 'faq' };
export interface Chapter { id: string; n: string; s: string; open?: Item[]; b: Block[] }

export const STEPS: { n: string; s: string; to: string }[] = [
  { n: 'Pick a league', s: 'Tap NBA or NFL at the top. Every page follows it.', to: 'around' },
  { n: 'Open Props', s: 'The whole board, with the best recent form first.', to: 'props' },
  { n: 'Narrow it down', s: 'Tap a quick filter or two. They stack.', to: 'props' },
  { n: 'Study the player', s: 'Move the line, check the defense and who is hurt.', to: 'player' },
  { n: 'Track your bet', s: 'Tap a price, type a wager. It is graded for you.', to: 'slip' },
];

export const CHAPTERS: Chapter[] = [
  { id: 'around', n: 'Getting around', s: 'The top of every page is the same. These eight things take you anywhere.', b: [
    { pic: 'nav', alt: 'The menu at the top of the site', pins: [
      ['League', 'Switch between NBA and NFL. You stay on the same kind of page when the other league has one.'],
      ['Main menu', 'Today is for the next games, Research is for the season, Tools does the maths, My bets keeps score.'],
      ['Pages in that section', 'This second row changes with the main menu.'],
      ['Games strip', 'Live and upcoming games slide by. Use the arrows, or pause it at the right end. Tap a game to open it.'],
      ['Search', 'Any player or team. Press / on a keyboard to open it from anywhere.'],
      ['Help and feedback', 'Report a bug, suggest a change or ask a question. Replies come back in the same place.'],
      ['Account and settings', 'Theme, colors, currency, odds format, your password and your backups.'],
      ['Slip', 'The bets you are building. The number shows how many are on it.'],
    ] },
    { own: 'phones' },
    { t: 'Handy to know', list: [
      ['Back', 'The arrow at the top left returns to the page you came from, with its filters still on.'],
      ['Hover for more', 'With a mouse, rest on an icon, a grade or a bar to see what it is made of.'],
      ['Next player', 'On a player page, the left and right arrow keys step through the list. Shift with up or down changes the stat.'],
      ['Share a view', 'Filters live in the address bar, so a copied link opens the same view for someone else.'],
    ] },
  ] },
  { id: 'account', n: 'Accounts and free views', s: 'Looking around is free. A free account opens everything.', open: [['Create free account', '/signup'], ['Log in', '/login']], b: [
    { t: 'Without an account', list: [
      ['3 free views a day', 'Three players, three teams and three games. The count starts again every day at midnight, server time.'],
      ['First three props', 'The props board shows its first three rows, so you can see how it works.'],
      ['Always open', 'The home page, the schedule, injuries and this guide never use up a view.'],
    ] },
    { t: 'With an account', list: [
      ['Everything unlocked', 'All players, games, tools and filters. There is nothing to pay.'],
      ['Bets that follow you', 'Tracked bets are saved to your account, so they show on your phone and your laptop.'],
      ['Your data is yours', 'Back up or restore your bets in My bets. Delete the account at any time in Settings.'],
    ] },
  ] },
  { id: 'props', n: 'Find a prop', s: 'The props board lists every player prop that a book has a price on, with how often it landed.', open: [['Open the props board', 'props']], b: [
    { clip: 'props', t: 'Filter the board', text: 'Two quick filters take it from hundreds of props to a handful.' },
    { pic: 'props', alt: 'The NBA props board with numbered parts', pins: [
      ['Overs or unders', 'Flips the whole table. Green always favors the side you picked.'],
      ['Markets, games, positions', 'Pick as many as you like. Under games, one tick selects a whole day.'],
      ['All filters', 'Opens the full panel, with 98 filters for the NBA and 74 for the NFL.'],
      ['Saved', 'Name the filters you have on and bring them back with one tap.'],
      ['Filter groups', 'The same filters, sorted by what they look at.'],
      ['Quick filters', 'One tap each. Use several together, such as Hit 8+ of last 10 and Perfect last 5.'],
      ['Line and books', 'The number to beat. A small arrow means it moved. Tap the books to compare them all.'],
      ['Best price', 'The best price for that side, and the book that has it. Tap it to add it to your slip.'],
      ['Matchup grade', 'How friendly the opponent is for this stat, from A+ to F.'],
      ['Hit rates', 'How often he cleared this line in the last 5, 10 and 20 games, this season, and against this team.'],
      ['Last 10 games', 'Green bars cleared the line and red bars did not. The newest is on the right.'],
      ['Defense rank', 'How tough this team is on his position. 1 is the toughest.'],
    ] },
    { pic: 'filters', alt: 'The filter panel', tall: true, pins: [
      ['Search the filters', 'Type a word such as pace, minutes or corner.'],
      ['Sportsbook', 'Show only what one book offers.'],
      ['Tap a level', 'The small number is how many props are left if you pick it.'],
      ['Or drag', 'Pull either end of the slider for an exact range.'],
      ['Show', 'Closes the panel. Everything you picked appears as a tag you can cross out.'],
    ] },
    { tip: 'When a quick filter is on, a line above the table says how that filter has done this season at closing prices. Most have lost a little, which is worth knowing before you follow one.' },
  ] },
  { id: 'player', n: 'Study a player', s: 'Everything about one prop on one page: past games, the line, the opponent and the price.', open: [['Pick a player from the board', 'props'], ['See season leaders', 'leaders']], b: [
    { clip: 'line', t: 'Move the line', text: 'Change the number and the chart, hit rates and prices all follow.' },
    { pic: 'player', alt: 'A player page with numbered parts', pins: [
      ['Teammates', 'His team, the opponent, or every player in the next games. Tap a name to jump to him.'],
      ['Stat', 'Points, rebounds, combos and more, each with its current line.'],
      ['Line', 'Raise it, lower it or type your own, such as 26.5.'],
      ['Over or under', 'Picks the side. The box beside it takes the price your own book gave you.'],
      ['Best price', 'The best book at this line. Open it to see every book and every line.'],
      ['More pages', 'Profile, shot zones, floor time, splits, and what happens when teammates sit.'],
      ['How far back', 'The last 5 to 30 games, this season, or only games against this opponent.'],
      ['Closing lines', 'The white marks show what the line really was on each night.'],
      ['Chart', 'Each bar is a game. The yellow line is your number, and the dashed bar is our projection for the next game.'],
      ['Search filters', 'Home, away, rest, minutes, opponent ranks and many more.'],
      ['Games like the next one', 'Suggested filters that match the coming game, with the record in each.'],
      ['Teammate out or in', 'Tap once for games he missed, twice for games he played.'],
    ] },
    { t: 'The tabs on a player page', list: [
      ['Overview', 'The chart, key defense, injury report, insights, prices and every past game.'],
      ['Profile', 'Where he ranks among regulars at his position.'],
      ['Zones or field maps', 'Where he shoots, assists, throws or catches, against what the opponent allows there.'],
      ['Floor time', 'When he is on the court, and how the score moves with him. NBA only.'],
      ['Weather', 'His record by wind, temperature, rain and roof. NFL only.'],
      ['Splits and opponent', 'Home and away, rest days, wins and losses, and similar players against this team.'],
      ['Role and teammates', 'How his numbers change with each teammate in or out.'],
    ] },
  ] },
  { id: 'defense', n: 'Defense and injuries', s: 'Two cards on the player page answer the usual questions: is this a good matchup, and who is missing?', open: [['Every injury', 'injuries'], ['Defense by position', 'defense']], b: [
    { pic: 'key', alt: 'Key defense and the injury report', pins: [
      ['Whole team or one position', 'What they allow to everyone, or only to guards, wings or centers.'],
      ['When', 'The whole season, the last 10 or 5 games, or at this venue.'],
      ['Badge', 'A plus is good for the over, a wave is average, a warning is bad for the over.'],
      ['Rank', '22/30 means 21 teams allow less. A higher rank is easier for the player.'],
      ['Best against them', 'The top player from each recent game against this team, and whether he went over.'],
      ['With and without', 'How this stat changes when that teammate sits. Tap it to see only those games.'],
      ['Status', 'OUT will not play. Q is questionable. Below it are the injury, the return date ESPN expects, and when it was reported.'],
    ] },
    { clip: 'injury', t: 'See games without a teammate', text: 'One tap on the number beside a name filters the whole page.' },
  ] },
  { id: 'zones', n: 'Shot zones and field maps', s: 'Where a player does his work, laid over how well the next opponent defends that spot.', b: [
    { clip: 'zones', t: 'Tap through the zones', text: 'Points shows shooting zones. Assists shows where his passes turn into baskets.' },
    { pic: 'zones', alt: 'Shooting zones with the paint selected', pins: [
      ['Zones', 'First his share of shots, then the opponent’s rank there. Green is soft and orange is tough. Tap one to select it.'],
      ['Player, both or defense', 'Look at the player alone, the defense alone, or one against the other.'],
      ['Every player or his position', 'Count what the opponent allows to everyone, or only to players like him.'],
      ['Rank in this zone', 'The same color code as the key defense card.'],
      ['How he shoots here', 'Pull-ups, layups, dunks and the rest, with makes and misses.'],
    ] },
    { pic: 'field', alt: 'An NFL field map of a quarterback’s throws', cap: 'In the NFL the same idea covers throws, catches and runs. Tap a part of the field for yards, completions, touchdowns and what the next defense gives up there.' },
  ] },
  { id: 'match', n: 'The match page', s: 'Tap any game to open it. The @ sign always marks the home team.', open: [['See the games', '']], b: [
    { pic: 'match', alt: 'A match page before the game', pins: [
      ['Spread', 'The favorite and by how much. Here Dallas is expected to win by 3.5.'],
      ['Chance to win', 'Worked out from the prices, with the book’s cut taken out.'],
      ['Total and expected score', 'What the odds say each team will score.'],
      ['Tabs', 'They change before, during and after the game.'],
      ['Jump to game lines', 'Takes you down to the spread, total and moneyline.'],
      ['Stat', 'Shows every player’s line for that stat.'],
      ['Books', 'Tap to compare every book on that prop.'],
    ] },
    { pic: 'lines', alt: 'Your own line, game lines and our projection', pins: [
      ['Type of line', 'Spread, game total or one team’s total.'],
      ['Set your own', 'Move it to any number, such as +15.5, or tap one in the row below.'],
      ['Add', 'Puts it on your slip. Type your book’s price first if it is different.'],
      ['Would have won', 'How often that line would have landed in past games.'],
      ['Game lines', 'Every book side by side. Tap any price to add it.'],
      ['Our projection', 'From team results only. The books have been more accurate, so use it as context.'],
    ] },
    { t: 'Before, during and after', list: [
      ['Before', 'Props, combos, matchup, stadium or weather, injuries and roles, form and history.'],
      ['During', 'Live, box score and props in play, plus everything about the matchup.'],
      ['After', 'Recap, box score, how props landed, rotation and the closing lines.'],
    ] },
  ] },
  { id: 'live', n: 'Live games', s: 'Scores, players on court and props in play update by themselves. You never need to refresh.', open: [['Open Live', 'live']], b: [
    { clip: 'live', t: 'Follow a game', text: 'Recorded from a real game: the lead, the players on court and every prop still in play.' },
    { pic: 'live', alt: 'A live NBA game', pins: [
      ['Covering', 'Who is winning against the spread right now, and by how much.'],
      ['Pace', 'The points so far and where the total is heading, next to the line.'],
      ['Props in play', 'Every line in this game, with how much each player still needs.'],
      ['On court now', 'The five players on the floor for each team, and how that group is doing.'],
      ['Points and line', 'The bar turns green once he clears the white mark, which is his line.'],
      ['Bench', 'Who is sitting, with minutes and points. Fouls and timeouts are beside it.'],
      ['How it is going', 'The lead through the game, and each team’s chance to win.'],
      ['Your own line', 'Track a live bet. Type the line and price your book is showing.'],
    ] },
  ] },
  { id: 'places', n: 'Stadiums and weather', s: 'The building matters in the NBA, and the sky matters in the NFL.', open: [['All 30 stadiums', '/nba/stadiums'], ['NFL weather', '/nfl/weather']], b: [
    { pic: 'stadium', alt: 'The Stadium tab of an NBA match', cap: 'The Stadium tab on every NBA match: how many points games there have, how hard it is to win, how visitors shoot, and each team’s trip.' },
    { pic: 'weather', alt: 'NFL weather for the week', cap: 'NFL weather shows each stadium now and at kickoff. The label says whether it is open air, indoors, or has a roof that can open. Switch between °F and °C at the top.' },
  ] },
  { id: 'slip', n: 'Build a slip', s: 'Tap a price anywhere to collect it. CourtLine PRO keeps the record. You place the bet yourself at your book.', b: [
    { clip: 'slip', t: 'Two props, one parlay', text: 'Tap prices, type a wager, and track it.' },
    { pic: 'slip', alt: 'The slip with two props on it', tall: true, pins: [
      ['Singles or parlay', 'Singles are separate bets. A parlay wins only if every leg wins. Ladder appears for one prop at several lines.'],
      ['Wager or units', 'Type a normal amount such as ₹1,000, or bet in units if you prefer.'],
      ['Price', 'Change it if your book gave you a different one. American and decimal both work.'],
      ['Wager', 'Tap the box and type. The site remembers your usual amount.'],
      ['Quick amounts', 'One tap for a common amount.'],
      ['Totals', 'What you are risking, what comes back if you win, and the profit.'],
      ['Track', 'Moves the bet to My bets, where it is followed and graded.'],
    ] },
    { tip: 'With two or more props from the same team on the slip, it also shows how often they all landed in the same game before.' },
  ] },
  { id: 'bets', n: 'Follow your bets', s: 'My bets fills in live while games are on, then marks each bet won or lost from the box score.', open: [['Open My bets', '/bets']], b: [
    { pic: 'bet', alt: 'Settled bets marked hit and missed', cap: 'Each leg shows the result against the line. A green tick is a hit and a red cross is a miss. These are made-up example bets.' },
    { pic: 'bets', alt: 'Profit and loss by day', cap: 'Made-up example bets.', pins: [
      ['All time', 'Your total profit or loss, next to today’s.'],
      ['Beat the close', 'How often you got a better number than the final one before the game. A good sign over time.'],
      ['Open, settled, profit and loss', 'What is running, what is finished, and the money.'],
      ['Dates', 'Today, yesterday, a week, a month or everything.'],
      ['Day by day', 'Green days made money and red days lost it. Tap one to see its bets.'],
      ['Profit by day', 'The same days as bars, with your running total below.'],
      ['Best and worst', 'Your best day, worst day and average.'],
    ] },
    { clip: 'bets', t: 'Check your results', text: 'From open bets to the profit on a single day.' },
    { t: 'How bets are graded', list: [
      ['Won or lost', 'Set from the official box score soon after the game ends.'],
      ['Push', 'The result landed exactly on the line, so the wager comes back.'],
      ['Void', 'The game was called off or the player did not play. The wager comes back.'],
      ['Fix it yourself', 'Use the pencil to change a price or wager, or the menu beside it to set the result by hand.'],
    ] },
  ] },
  { id: 'pages', n: 'Every page', s: 'What each page is for. Tap a card to open it.', b: [{ own: 'pages' }] },
  { id: 'words', n: 'Colors and words', s: 'The same colors, grades and short names are used on every page.', b: [{ own: 'looks' }, { own: 'words' }] },
  { id: 'faq', n: 'Common questions', s: 'Quick answers. If yours is missing, ask us and we will reply in the site.', b: [{ own: 'faq' }] },
];

/** Path, picture, name, what it answers, how to use it. A path without a slash belongs to the league you are in. */
export const PAGES: { g: string; a: { p: string; pic: string; n: string; s: string; only?: 'NBA' | 'NFL' }[] }[] = [
  { g: 'Today', a: [
    { p: '/', pic: 'home', n: 'Home', s: 'Your day at a glance: the next big game, props in good form, your bets and the schedule.' },
    { p: '', pic: 'games', n: 'Games', s: 'The schedule. Pick a day at the top, then tap a game to open its match page.' },
    { p: 'live', pic: 'tlive', n: 'Live', s: 'Every game being played, and every prop in it next to where the player stands.' },
    { p: 'props', pic: 'tprops', n: 'Props', s: 'Every player prop with prices, hit rates and a matchup grade. Start here.' },
    { p: 'sheet', pic: 'sheet', n: 'Cheat sheet', s: 'One row for each team: expected points, rest and the defense it faces.' },
    { p: 'combos', pic: 'combos', n: 'Combos', s: 'Teammates whose props tend to land together. Tap a square to add the pair.' },
    { p: 'trends', pic: 'trends', n: 'Trends', s: 'The strongest streaks that fit tonight, next to how often the price needs to win.' },
    { p: 'first', pic: 'first', n: 'First to score', s: 'Who wins the tip and who scores first. Touchdowns in the NFL.' },
    { p: 'odds', pic: 'odds', n: 'Odds', s: 'All books side by side, gaps between them, and game lines.' },
    { p: 'weather', pic: 'tweather', n: 'Weather', s: 'Every NFL stadium now and at kickoff, with wind, rain and the roof.', only: 'NFL' },
  ] },
  { g: 'Research', a: [
    { p: 'leaders', pic: 'leaders', n: 'Players', s: 'Season averages for everyone. Tap a heading to sort by it.' },
    { p: 'compare', pic: 'compare', n: 'Compare', s: 'Up to three players side by side, with their form and lines.' },
    { p: 'explore', pic: 'explore', n: 'Explorer', s: 'Plot any two stats against each other and spot who stands out.' },
    { p: 'teams', pic: 'teams', n: 'Teams', s: 'Records, offense, defense and pace. Tap a team for lineups and form.' },
    { p: 'power', pic: 'power', n: 'Power ratings', s: 'How good each team is once the schedule is taken into account.' },
    { p: 'defense', pic: 'defense', n: 'Defense', s: 'What every team allows to each position. Rank 1 is the toughest.' },
    { p: 'refs', pic: 'refs', n: 'Officials', s: 'Points, fouls and overs in the games each referee worked.' },
    { p: 'stadiums', pic: 'stadiums', n: 'Stadiums', s: 'All 30 NBA buildings compared by scoring, crowd and home wins.', only: 'NBA' },
    { p: 'injuries', pic: 'injuries', n: 'Injuries', s: 'Who is out or doubtful, team by team, with the soonest games first.' },
  ] },
  { g: 'Tools', a: [
    { p: 'tester', pic: 'tester', n: 'Strategy tester', s: 'Set your own rules and see what they would have won or lost this season.' },
    { p: 'alts', pic: 'alts', n: 'Alternate lines', s: 'Higher and lower lines for a prop, with how often each one was cleared.' },
    { p: 'roles', pic: 'roles', n: 'Role changes', s: 'Players whose minutes, shots or usage moved in the last few games.' },
    { p: 'boost', pic: 'boost', n: 'Injury boost', s: 'What teammates did in the games a missing player sat out.' },
    { p: 'calc', pic: 'calc', n: 'Calculators', s: 'Convert odds, find a fair price, and work out parlays and hedges.' },
    { p: 'model', pic: 'model', n: 'What works', s: 'Popular betting ideas tested on real closing prices, good or bad.' },
  ] },
  { g: 'Yours', a: [
    { p: '/bets', pic: 'tbets', n: 'My bets', s: 'Open bets with live progress, settled bets, and profit by day.' },
    { p: '/settings', pic: 'settings', n: 'Settings', s: 'Theme, colors, odds format, currency, usual wager and table columns.' },
    { p: '/status', pic: 'status', n: 'Data status', s: 'Where every number comes from and when it was last checked.' },
  ] },
];

export const WORDS: [group: string, items: Item[]][] = [
  ['Betting', [
    ['Prop', 'A bet on one player’s stat, not on who wins. Example: over 24.5 points.'],
    ['Line', 'The number to beat.'],
    ['Over and under', 'Over wins if the player finishes above the line. Under wins if he stays below it.'],
    ['Spread', 'The points a team gives or gets. −3.5 must win by 4 or more. +3.5 can lose by up to 3.'],
    ['Total', 'Both teams’ points added together.'],
    ['Moneyline', 'Who wins the game, at any score.'],
    ['Parlay', 'Several bets joined into one. Every leg has to win.'],
    ['Leg', 'One of the bets inside a parlay.'],
    ['Alternate line', 'A higher or lower line than the main one, at a different price.'],
    ['Unit', 'Your usual bet size, used to compare results fairly.'],
  ]],
  ['Prices', [
    ['−110', 'American odds. Risk 110 to win 100. In decimal it is 1.91.'],
    ['+150', 'Risk 100 to win 150. In decimal it is 2.50.'],
    ['Price needs', 'How often a bet at this price has to win for you to break even.'],
    ['Fair odds', 'The price with the book’s cut taken out. It is an estimate, not an offer.'],
    ['Value', 'The average return at this price against the fair one. Most are below zero.'],
    ['Closing line', 'The last number before the game starts. It is usually the most accurate one.'],
    ['Middle', 'Two books differ so much that both of your bets can win.'],
    ['Margin', 'The cut a book builds into its prices.'],
  ]],
  ['Stats', [
    ['L5, L10, L20', 'The last 5, 10 or 20 games.'],
    ['H2H', 'Games against this same opponent.'],
    ['Hit rate', 'How often the player cleared this line.'],
    ['DvP', 'Defense against his position. Rank 1 is the toughest.'],
    ['Pace', 'How many possessions a team plays. Faster games give everyone more chances.'],
    ['Usage', 'The share of his team’s plays a player finishes while on court.'],
    ['ORtg and DRtg', 'Points scored and allowed for every 100 possessions.'],
    ['Median', 'The middle result. Half of his games were above it.'],
    ['PRA, P+R, P+A', 'Points, rebounds and assists added together.'],
    ['Proj', 'Our own estimate for the next game. Closing lines have been more accurate.'],
  ]],
];

export const FAQ: Item[] = [
  ['Why is there a dash where a number should be?', 'The source did not have it. The site never fills a gap with a guess.'],
  ['Where do the numbers come from?', 'Games, box scores and injuries come from ESPN and nflverse. Prices come from DraftKings, Unibet, Bovada and Polymarket. The Data status page lists every source and when it was last checked.'],
  ['How often does it update?', 'Scores every 45 seconds during games, prices every 8 minutes and injuries every 10 minutes. Pages refresh by themselves.'],
  ['Why are there no props for my game yet?', 'Books usually post player props the night before or on the morning of a game. The match page fills in once they do.'],
  ['Does a green number mean I should bet it?', 'No. It means it happened often in past games, and the price usually already knows that. We tested the popular ideas at closing prices and none of the simple ones made money this season.'],
  ['Can I place bets here?', 'No. CourtLine PRO is for research and for keeping score. You place the bet at your own book.'],
  ['How do I change the currency, odds or theme?', 'Open Settings from the icon at the top right. The currency can be rupees, dollars and more. There are four themes, blue and orange colors if red and green look alike, and American or decimal odds.'],
  ['I forgot my password. What now?', 'The site does not send email. Open Help and feedback, write from the address you signed up with, and an admin can reset it.'],
  ['Something looks wrong. How do I report it?', 'Open Help and feedback, pick Report a bug and add a screenshot. You can write without an account, and the reply shows in the same place.'],
];
