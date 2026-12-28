import {swipeDirection} from '../core/motion-policy.js';
import {cancelCardMotion,followDrag,releaseDrag} from '../engines/motion.js';
import {onMotionChange} from '../engines/performance.js';

// Leave scroll, pinch, interactive controls and both system edges to the browser.
// The list follows one finger only after horizontal intent is unambiguous.
export function initDaySwipe(list,enabled,advance){
    let start=null;
    function reset(){
        start=null;
        releaseDrag(list);
    }
    onMotionChange(reset);
    document.addEventListener('1a:screenchange',reset);
    window.addEventListener('pagehide',reset);
    document.addEventListener('touchstart',event=>{
        if(start)reset();
        if(event.touches.length!==1||!list.contains(event.target)||!enabled())return;
        if(event.target.closest('a,textarea,input,select,button:not(.ws-primary),summary'))return;
        const finger=event.touches[0];
        if(finger.clientX<24||finger.clientX>innerWidth-24)return;
        cancelCardMotion();
        start={x:finger.clientX,y:finger.clientY,id:finger.identifier,locked:false};
    },{passive:true});
    document.addEventListener('touchmove',event=>{
        if(!start)return;
        const finger=event.touches[0];
        if(event.touches.length!==1||finger.identifier!==start.id||!enabled())return reset();
        const dx=finger.clientX-start.x,dy=finger.clientY-start.y;
        if(!start.locked){
            if(Math.abs(dy)>10&&Math.abs(dx)<=Math.abs(dy)*1.35)return reset();
            if(Math.abs(dx)<12||Math.abs(dx)<=Math.abs(dy)*1.35)return;
            start.locked=true;
        }
        followDrag(list,dx);
    },{passive:true});
    document.addEventListener('touchend',event=>{
        if(!start)return;
        const finger=event.changedTouches[0];
        const step=start.locked&&!event.touches.length&&finger?.identifier===start.id&&enabled()
            ?swipeDirection(finger.clientX-start.x,finger.clientY-start.y,innerWidth):0;
        start=null;
        const moved=step&&advance(step);
        releaseDrag(list,!moved);
    },{passive:true});
    document.addEventListener('touchcancel',reset,{passive:true});
}
