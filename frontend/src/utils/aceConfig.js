// Ace Editor configuration for worker paths
import ace from 'ace-builds';

// Load basic modes and extensions
import 'ace-builds/src-noconflict/mode-javascript';
import 'ace-builds/src-noconflict/mode-typescript';
import 'ace-builds/src-noconflict/theme-monokai';
import 'ace-builds/src-noconflict/theme-github';
import 'ace-builds/src-noconflict/theme-tomorrow';
import 'ace-builds/src-noconflict/ext-language_tools';

// Disable workers to avoid issues with webpack loader syntax
ace.config.set('useWorker', false);

// Set proper paths for modules
ace.config.set('basePath', '/node_modules/ace-builds/src-noconflict');
ace.config.set('modePath', '/node_modules/ace-builds/src-noconflict');
ace.config.set('themePath', '/node_modules/ace-builds/src-noconflict');
ace.config.set('workerPath', '/node_modules/ace-builds/src-noconflict');

export default ace;
