// English dictionary, keyed by the French text used in the code. One file per area of the interface.
import common from './common.mjs';
import shell from './shell.mjs';
import overview from './overview.mjs';
import characters from './characters.mjs';
import teams from './teams.mjs';
import lib from './lib.mjs';
export default Object.assign({}, common, lib, shell, overview, characters, teams);
