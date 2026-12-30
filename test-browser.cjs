// Shared, platform-neutral browser path and local file URL for every suite.
const { chromium } = require('playwright');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
function launch(){
  const executablePath=process.env.ATLAS_CHROME?.trim();
  const channel=process.env.ATLAS_BROWSER_CHANNEL?.trim();
  if(executablePath&&channel)throw new Error('Set ATLAS_CHROME or ATLAS_BROWSER_CHANNEL, not both.');
  return chromium.launch({headless:true,...(executablePath?{executablePath}:channel?{channel}:{}),...(process.platform==='linux'?{args:['--no-sandbox']}: {})});
}
function htmlURL(){return pathToFileURL(path.join(__dirname,'dist','Atlas-自由画布.html')).href}
module.exports={launch,htmlURL};
