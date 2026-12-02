
import { crc32 } from 'node:zlib';

const signature=Buffer.from('89504e470d0a1a0a','hex');
const metadata=new Set(['tEXt','zTXt','iTXt','eXIf','tIME']);
const pngColorDepth={0:[1,2,4,8,16],2:[8,16],3:[1,2,4,8],4:[8,16],6:[8,16]};
const frames=new Set([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf]);
const dimension=(width,height)=>width>0 && height>0 && width<=4096 && height<=4096;

function png(bytes) {
  if (bytes.length<57 || !bytes.subarray(0,8).equals(signature)) return null;
  let offset=8, header=false, pixels=false, palette=false, color;
  const parts=[signature];
  while (offset+12<=bytes.length) {
    const size=bytes.readUInt32BE(offset);
    const end=offset+12+size;
    if(end>bytes.length) return null;
    const name=bytes.toString('ascii',offset+4,offset+8);
    const chunk=bytes.subarray(offset+8,end-4);
    if(!/^[A-Za-z]{4}$/.test(name)||crc32(bytes.subarray(offset+4,end-4))!==bytes.readUInt32BE(end-4)) return null;
    if (!header && name!=='IHDR') return null;
    if(name==='IHDR') {
      if(header||size!==13||!dimension(chunk.readUInt32BE(0),chunk.readUInt32BE(4))) return null;
      color=chunk[9];
      if(!pngColorDepth[color]?.includes(chunk[8])||chunk[10]!==0||chunk[11]!==0||chunk[12]>1) return null;
      header=true;
    } else if(name==='PLTE') {
      if(palette||pixels||size===0||size>768||size%3!==0||color===0||color===4) return null;
      palette=true;
    } else if(name==='IDAT') {
      if(color===3&&!palette) return null;
      pixels ||= size>0;
    } else if(name==='IEND') {
      return size===0&&pixels&&end===bytes.length?Buffer.concat([...parts,bytes.subarray(offset,end)]):null;
    } else if(name.charCodeAt(0)<97) {
      return null;
    }
    if(!metadata.has(name)) parts.push(bytes.subarray(offset,end));
    offset=end;
  }
  return null;
}

function jpeg(bytes) {
  if(bytes[0]!==0xff||bytes[1]!==0xd8) return null;
  let offset=2, frame=false, scan=false, inScan=false, data=false;
  const parts=[bytes.subarray(0,2)];
  while(offset<bytes.length) {
    let start=offset;
    if(inScan){
      start=bytes.indexOf(0xff,offset);
      if(start<0) return null;
      if(start>offset){parts.push(bytes.subarray(offset,start));data=true;}
    }
    if(bytes[start]!==0xff) return null;
    offset=start;
    while(bytes[offset]===0xff)offset++;
    const marker=bytes[offset++];
    if(marker===undefined) return null;
    if(marker===0 || (marker>=0xd0 && marker<=0xd7)){
      if(!inScan)return null;
      parts.push(bytes.subarray(start,offset));
      data=true;
      continue;
    }
    inScan=false;
    if(marker===0xd9)return frame&&scan&&data&&offset===bytes.length?Buffer.concat([...parts,bytes.subarray(start,offset)]):null;
    if(marker<0xc0||marker===0xd8||offset+2>bytes.length)return null;
    const size=bytes.readUInt16BE(offset);
    const end=offset+size;
    if(size<2||end>bytes.length)return null;
    if(frames.has(marker)){
      if(frame||size<11||!dimension(bytes.readUInt16BE(offset+5),bytes.readUInt16BE(offset+3)))return null;
      const components=bytes[offset+7];
      if(components<1||components>4||size!==8+3*components)return null;
      frame=true;
    }
    if(marker===0xda){
      const components=bytes[offset+2];
      if(!frame||components<1||components>4||size!==6+2*components)return null;
      scan=true;
      inScan=true;
    }
    const ancillary=marker===0xfe||(marker>=0xe0&&marker<=0xef);
    if(!ancillary||marker===0xee||(marker===0xe0&&size===16&&bytes.toString('ascii',offset+2,offset+7)==='JFIF\0')){
      parts.push(bytes.subarray(start,end));
    }
    offset=end;
  }
  return null;
}

export function cleanImage(bytes) {
  const cleanPng=png(bytes);
  if(cleanPng)return {bytes:cleanPng,type:'image/png'};
  const cleanJpeg=jpeg(bytes);
  return cleanJpeg?{bytes:cleanJpeg,type:'image/jpeg'}:null;
}
