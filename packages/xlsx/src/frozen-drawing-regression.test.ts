import { describe, expect, it } from 'vitest';
import { renderViewport } from './renderer.js';
import type { Worksheet, Styles } from './types.js';

type Rect = [number, number, number, number];
const intersect = (a: Rect,b: Rect): Rect => {
  const x=Math.max(a[0],b[0]), y=Math.max(a[1],b[1]);
  return [x,y,Math.max(0,Math.min(a[0]+a[2],b[0]+b[2])-x),Math.max(0,Math.min(a[1]+a[3],b[1]+b[3])-y)];
};
function paint(rows: number, cols: number, row=10, col=10, span=1, rtl=false, offset=0) {
  const image = {width:64,height:20} as CanvasImageSource;
  let clip: Rect=[0,0,800,600],path: Rect=clip;
  const stack: Rect[]=[];const visible:Rect[]=[];
  const state:Record<string,unknown>={globalAlpha:1};
  const ctx=new Proxy(state,{get(_,k){
    if(k==='canvas')return {width:800,height:600};
    if(k==='measureText')return ()=>({width:7});
    if(k==='save')return ()=>stack.push([...clip]);
    if(k==='restore')return ()=>{clip=stack.pop()!;};
    if(k==='rect')return (...r:number[])=>{path=r as Rect;};
    if(k==='clip')return ()=>{clip=intersect(clip,path);};
    if(k==='drawImage')return (...a:unknown[])=>{
      if(a[0]!==image)return;
      const r=intersect(a.slice(-4) as Rect,clip);
      if(r[2]>0&&r[3]>0)visible.push(r);
    };
    if(k==='createLinearGradient'||k==='createRadialGradient')return ()=>({addColorStop(){}});
    return state[String(k)]??(()=>{});
  },set(t,k,v){t[String(k)]=v;return true;}}) as unknown as CanvasRenderingContext2D;
  const ws={rightToLeft:rtl,name:'Pane control',rows:[],colWidths:{},rowHeights:{},defaultColWidth:8.43,defaultRowHeight:15,
    defaultRowHeightCustom:true,mergeCells:[],freezeRows:rows,freezeCols:cols,conditionalFormats:[],charts:[],
    images:[{fromCol:0,fromColOff:0,fromRow:0,fromRowOff:0,toCol:span,toColOff:0,toRow:span,toRowOff:0,imagePath:'control.png',mimeType:'image/png'}]} as unknown as Worksheet;
  renderViewport(ctx,ws,{fonts:[],fills:[],borders:[],cellXfs:[],numFmts:[],dxfs:[]} as Styles,
    {row,col,rows:20,cols:20},{freezeRows:rows,freezeCols:cols,scrollOffsetX:offset,scrollOffsetY:offset,loadedImages:new Map([['control.png',image]])});
  return visible;
}

describe('drawings in frozen worksheet panes',()=>{
  it.each([[1,0,10,1],[0,1,1,10],[1,1,10,10]])('keeps a fixed picture visible for row/column splits %j', (r,c,row,col)=>{
    const reference=paint(0,0,1,1);
    expect(reference).toHaveLength(1);
    expect(paint(r,c,row,col)).toEqual(reference);
  });
  it('clips crossing drawings to disjoint panes without double alpha composition',()=>{
    const full=paint(0,0,1,1,2)[0];
    const parts=paint(1,1,2,2,2);
    expect(parts).toHaveLength(4);
    expect(parts.reduce((n,r)=>n+r[2]*r[3],0)).toBeCloseTo(full[2]*full[3],5);
    for(let i=0;i<parts.length;i++)for(let j=i+1;j<parts.length;j++){
      const r=intersect(parts[i],parts[j]);expect(r[2]*r[3]).toBe(0);
    }
  });
  it('keeps a corner picture stationary during fractional scrolling', () => {
    expect(paint(1,1,10,10,1,false,7.5)).toEqual(paint(0,0,1,1));
  });
  it('mirrors the frozen corner with the RTL sheet instead of the scrolling pane', () => {
    expect(paint(1,1,10,10,1,true)).toEqual(paint(0,0,1,1,1,true));
  });
  it('does not resurrect a scrolled-away picture without frozen bands',()=>{
    expect(paint(0,0,10,10)).toEqual([]);
  });
});
