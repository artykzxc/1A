// Photo coordinates use CSS pixels relative to the centre of the viewport.
// Scale 1 always fits the whole image, including after a quarter turn.
export const MAX_ZOOM=5;
const clamp=(n,min,max)=>Math.max(min,Math.min(n,max));
export function fitPhoto(width,height,screenWidth,screenHeight,turns=0){
    const sideways=turns%2!==0;
    const w=sideways?height:width,h=sideways?width:height;
    const fit=Math.min(screenWidth/w,screenHeight/h);
    return {width:width*fit,height:height*fit,w:w*fit,h:h*fit,screenWidth,screenHeight};
}

export function movePhoto(frame,view,scale,from={x:0,y:0},to=from){
    const zoom=clamp(scale,1,MAX_ZOOM);
    const move=(axis,side,screen)=>{
        const limit=Math.max(0,(side*zoom-screen)/2);
        if(!limit)return 0;
        // Preserve the image point under the fingers while pinching and panning.
        return clamp(to[axis]-(from[axis]-view[axis])*zoom/view.zoom,-limit,limit);
    };
    return {zoom,x:move('x',frame.w,frame.screenWidth),y:move('y',frame.h,frame.screenHeight)};
}

export const canReadText=name=>/\.(txt|md|csv)$/i.test(name);
const chunk=24*1024;
export const pageCount=blob=>Math.ceil(blob.size/chunk);

// Adjacent pages choose the same split by looking back at most 128 bytes.
// Prefer whitespace, falling back to a complete UTF-8 character. Never
// produce an empty last page just because the last code point straddles a split.
export async function readPage(blob,index){
    const total=pageCount(blob);
    if(!Number.isInteger(index)||index<0||index>=total)throw Error('Нет такой страницы');
    const offset=index*chunk,lookback=128,start=Math.max(0,offset-lookback);
    const bytes=new Uint8Array(await blob.slice(start,offset+chunk+1).arrayBuffer());
    function split(pos){
        for(let i=pos-1;i>=pos-lookback;i--){
            if(bytes[i]===10||bytes[i]===32||bytes[i]===9)return i+1;
        }
        while((bytes[pos]&0xc0)===0x80)pos--;
        return pos;
    }
    const a=index?split(offset-start):0;
    const b=index===total-1?bytes.length:split(offset+chunk-start);
    return new TextDecoder('utf-8',{fatal:true,ignoreBOM:index>0}).decode(bytes.subarray(a,b));
}
