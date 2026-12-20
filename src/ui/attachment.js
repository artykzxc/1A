// Decode only visible previews. The decoded image remains available after load.
export function showAttachment(image,file,store){
    image.alt=file.name;
    image.attachment=file;
    if(file.data){image.src=file.data;return;}
    store.blob(file).then(blob=>{
        if(!image.isConnected||image.attachment!==file||image.closest('dialog:not([open])'))return;
        const url=URL.createObjectURL(blob);
        const release=()=>{
            URL.revokeObjectURL(url);
            image.removeEventListener('load',release);
            image.removeEventListener('error',release);
            window.removeEventListener('pagehide',release);
        };
        image.addEventListener('load',release);
        image.addEventListener('error',release);
        window.addEventListener('pagehide',release);
        image.src=url;
    }).catch(()=>{image.alt='Ошибка загрузки · '+file.name;});
}
export function previewAttachment(image,file,store){
    image.alt=file.name;
    if(!globalThis.IntersectionObserver){showAttachment(image,file,store);return;}
    const observer=new IntersectionObserver(entries=>{
        if(entries.some(e=>e.isIntersecting)){
            observer.disconnect();showAttachment(image,file,store);
        }else if(!image.isConnected)observer.disconnect();
    });
    observer.observe(image);
}
