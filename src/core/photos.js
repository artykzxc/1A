// Local photo attachments. Raster re-encoding strips metadata and avoids storing originals.
export const MAX_PHOTOS = 4;
export const MAX_PHOTO_BYTES = 280_000;
export const MAX_SOURCE_BYTES = 20_000_000;
export const MAX_PHOTO_EDGE = 1600;
const prefix = 'data:image/jpeg;base64,';

export function validatePhotos(raw = []) {
    if (!Array.isArray(raw) || raw.length > MAX_PHOTOS) throw Error(`До ${MAX_PHOTOS} фото на запись`);
    return raw.map(photo => {
        if (!photo || typeof photo.name !== 'string' || !photo.name.trim() || photo.name.length > 120 || typeof photo.data !== 'string' || !photo.data.startsWith(prefix)) throw Error('Некорректное вложение');
        const encoded = photo.data.slice(prefix.length);
        if (encoded.length > Math.ceil(MAX_PHOTO_BYTES / 3) * 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded) || encoded.length % 4) throw Error('Некорректный размер или формат фото');
        const bytes = atob(encoded);
        if (bytes.length > MAX_PHOTO_BYTES || bytes.length < 4 || bytes.charCodeAt(0) !== 255 || bytes.charCodeAt(1) !== 216 || bytes.charCodeAt(bytes.length-2) !== 255 || bytes.charCodeAt(bytes.length-1) !== 217) throw Error('Некорректное JPEG-фото');
        // Read JPEG SOF dimensions before allowing imported images into the UI.
        let pos=2, valid=false;
        while(pos+4<bytes.length){
            if(bytes.charCodeAt(pos++)!==255)break;
            while(bytes.charCodeAt(pos)===255)pos++;
            const marker=bytes.charCodeAt(pos++);
            if(marker===0xda||marker===0xd9)break;
            const size=bytes.charCodeAt(pos)*256+bytes.charCodeAt(pos+1);
            if(size<2||pos+size>bytes.length)break;
            if([0xc0,0xc1,0xc2].includes(marker)&&size>=8){
                const height=bytes.charCodeAt(pos+3)*256+bytes.charCodeAt(pos+4), width=bytes.charCodeAt(pos+5)*256+bytes.charCodeAt(pos+6);
                valid=width>0&&height>0&&width<=MAX_PHOTO_EDGE&&height<=MAX_PHOTO_EDGE;break;
            }
            pos+=size;
        }
        if(!valid)throw Error('Некорректное разрешение фото');
        return {name:photo.name.trim(),data:photo.data};
    });
}
const dataURL = blob => new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('Не удалось прочитать фото'));reader.readAsDataURL(blob);});
const jpeg = (canvas,quality) => new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Не удалось сжать фото')),'image/jpeg',quality));

export async function preparePhoto(file) {
    if (!file?.size || file.size > MAX_SOURCE_BYTES) throw Error('Фото должно быть не больше 20 МБ');
    if (!/^image\/(jpeg|png|webp|gif|avif|heic|heif)$/i.test(file.type) && !(file.type===''&&/\.(jpe?g|png|webp|gif|avif|heic|heif)$/i.test(file.name))) throw Error('Выберите обычную фотографию (JPEG, PNG, WebP и др.)');
    const url=URL.createObjectURL(file), image=new Image(), canvas=document.createElement('canvas');
    try {
        await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(Error('Браузер не поддерживает этот формат фото'));image.src=url;});
        const w=image.naturalWidth,h=image.naturalHeight;
        if(!w||!h||w*h>50_000_000)throw Error('Слишком большое разрешение фото');
        let edge=MAX_PHOTO_EDGE;
        const ctx=canvas.getContext('2d',{alpha:false});
        if(!ctx)throw Error('Обработка фото недоступна');
        for(let pass=0;pass<5;pass++,edge=Math.floor(edge*.8)){
            const scale=Math.min(1,edge/Math.max(w,h));
            canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
            ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
            for(const quality of [.88,.76,.64]){
                const blob=await jpeg(canvas,quality);
                if(blob.size<=MAX_PHOTO_BYTES)return validatePhotos([{name:String(file.name||'Фото').slice(0,120).trim()||'Фото',data:await dataURL(blob)}])[0];
            }
        }
        throw Error('Не удалось уменьшить фото до допустимого размера');
    } finally {URL.revokeObjectURL(url);image.src='';canvas.width=canvas.height=0;}
}
