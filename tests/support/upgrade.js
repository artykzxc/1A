import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';

// Keep the real browser install, waiting worker and cache lifecycle. No
// request interception, no remote deployment and no access to user data.
export async function upgradeSite(prior){
    let site=prior,staleIndex=false;
    const types={js:'text/javascript',css:'text/css',html:'text/html',json:'application/json',
        webmanifest:'application/manifest+json',svg:'image/svg+xml',png:'image/png',wav:'audio/wav'};
    const server=createServer(async(req,res)=>{
        try{
            const path=new URL(req.url,'http://localhost').pathname;
            if(!/^\/1A\/(?:assets\/(?:icons\/)?|sonic\/)?[\w.-]*$/.test(path))throw Error('Unknown path');
            const name=path.slice(4)||'index.html';
            const bytes=await readFile((staleIndex&&name==='index.html'?prior:site)+'/'+name);
            res.writeHead(200,{'Content-Type':types[name.split('.').pop()]??'application/octet-stream','Cache-Control':'no-store'});
            res.end(bytes);
        }catch{res.writeHead(404);res.end();}
    });
    await new Promise((ok,fail)=>server.once('error',fail).listen(0,'127.0.0.1',ok));
    return {
        url:'http://127.0.0.1:'+server.address().port+'/1A/',
        switchBuild(next='dist',{mixed=false}={}){site=next;staleIndex=mixed;},
        async close(){
            server.closeAllConnections();
            await new Promise(resolve=>server.close(resolve));
        }
    };
}
