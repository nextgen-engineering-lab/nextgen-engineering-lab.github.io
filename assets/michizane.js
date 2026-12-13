// Michizane v1.6 startup ribbon. The site uses only its geometry and optical shader.
// No app process, network service, microphone or camera is involved.
(() => {
  'use strict';
  const palette = ["#9a4ae3", "#ae83eb", "#e3b8ef", "#fda0a8", "#f66294", "#feadca", "#e8b3e8", "#dab7f5", "#452689", "#4a299c", "#ac7dc7", "#f9b9b7", "#cf4565", "#f07e98", "#ebcbee", "#8468cb", "#d0b1ea", "#6c40cf", "#e7d9fb", "#fde8ed", "#fed3da", "#fed7e6", "#f0d8fb", "#c7b1f0"];
  const fragment = `#version 300 es
precision highp float;
 out vec4 outColor;
 in vec3 localPosition,localNormal;uniform vec3 cameraLocal,pink,purple;
 uniform vec3 referenceColors[24];uniform mat3 worldRotation;uniform float tubeRadius,phase,roughness,gloss,transmission;

 vec3 paletteRow(float angle,int row){
  float t=mod(angle+6.2831853,6.2831853)/.78539816;
  int i=int(floor(t));int j=int(mod(float(i+1),8.));
  float f=fract(t);f=f*f*(3.-2.*f);
  return mix(referenceColors[row*8+i],referenceColors[row*8+j],f);
 }
 vec3 sampledPalette(float angle,float radial){
  float t=clamp((radial+.76)/1.46,0.,1.)*2.;
  if(t<1.)return mix(paletteRow(angle,0),paletteRow(angle,1),smoothstep(0.,1.,t));
  return mix(paletteRow(angle,1),paletteRow(angle,2),smoothstep(0.,1.,t-1.));
 }
 vec3 linearRGB(vec3 c){return pow(c,vec3(2.2));}
 vec3 palette(vec3 p){
  float a=atan(p.y,p.x)-phase;
  float side=smoothstep(-.8,.85,cos(a-.20));
  vec3 rose=mix(pink,linearRGB(vec3(.96,.30,.48)),.85);
  vec3 violet=mix(purple,linearRGB(vec3(.31,.09,.68)),.97);
  vec3 c=mix(rose,violet,side);
  float lower=1.-smoothstep(-.95,.3,sin(a));
  vec3 pale=mix(linearRGB(vec3(1.,.76,.86)),linearRGB(vec3(.76,.59,.93)),side);
  return mix(c,pale,lower*.58);
 }
 vec3 softEnvironment(vec3 d){
  d=normalize(worldRotation*d);
  // Low-frequency, bounded illumination: no light cards or bright white lines.
  float broad=pow(max(dot(d,normalize(vec3(-.6,.8,1.))),0.),2.);
  return vec3(.78+.17*broad);
 }
 void main(){
  vec3 P=localPosition,N=normalize(localNormal),V=normalize(cameraLocal-P);
  float a=atan(P.y,P.x);
  float radial=clamp((length(P.xy)-2.16)/tubeRadius,-1.,1.);
  float section=atan(P.z/.74,length(P.xy)-2.16);
  vec3 ray=refract(-V,N,1./1.48);
  float facing=clamp(dot(N,V),0.,1.);
  // Mean optical distance through the soft lens-like cross-section.
  float path=2.*tubeRadius*.74*sqrt(max(.08,1.-.72*radial*radial));
  vec3 center=P+ray*path*.5;
  vec3 pigment=palette(center);
  vec3 absorb=-log(max(pigment,vec3(.008)))/(tubeRadius*1.15);
  vec3 transmitted=exp(-absorb*path)*softEnvironment(ray);
  // Curved internal laminae are a smooth volume-density field, not geometry grooves.
  // Their geometry remains fixed when the pigment phase circulates.
  float flow=section*2.+a*3.+.65;
  float cycle=fract(flow/6.2831853);
  float layer=smoothstep(0.,.075,cycle)*(1.-smoothstep(.12,1.,cycle));
  vec3 milky=mix(palette(P),vec3(.96),.65);
  float scatter=.02+.46*layer;
  vec3 diffuseTransmission=mix(transmitted,milky,scatter);
  float softLight=.80+.20*max(dot(normalize(worldRotation*N),normalize(vec3(-.6,.8,1.))),0.);
  vec3 color=mix(pigment,diffuseTransmission,transmission)*softLight;
  float lensLight=pow(max(dot(N,normalize(vec3(-.65,-.6,1.))),0.),3.);
  color=mix(color,milky,lensLight*.23);
  float edgeDiffusion=pow(1.-facing,.65);
  color=mix(color,milky,edgeDiffusion*.16);
  float satinLobe=pow(max(dot(normalize(worldRotation*N),normalize(vec3(-.65,.65,1.))),0.),4.);
  color=mix(color,milky,satinLobe*.10);
  // Weak, broad Fresnel reflection; no specular spikes, bloom or emissive term.
  float fresnel=.035+.11*pow(1.-facing,3.);
  color=mix(color,softEnvironment(reflect(-V,N)),fresnel*(.4+.3*gloss));
  // Soft internal boundary, intentionally tinted and capped below white.
  float rim=exp(-pow(abs(cycle-.065)/(.018+roughness*.025),2.));
  color=mix(color,milky,rim*.22);
  vec3 referenceTint=sampledPalette(a-phase,radial);
  vec3 correction=mix(pink/linearRGB(vec3(.88235,.41961,.54902)),purple/linearRGB(vec3(.28627,.21569,.34902)),smoothstep(-.8,.8,cos(a-phase)));
  referenceTint*=clamp(mix(vec3(1.),correction,.2),vec3(.2),vec3(2.));
  // Sparse 24-color calibration, not an image texture; live normals still shade the surface.
  color=mix(color,referenceTint*(.92+.08*facing),.94);
  color=mix(color,mix(referenceTint,vec3(.94),.6),layer*.12+rim*.34);
  float overlapShade=exp(-pow(abs(cycle-.96)/.065,2.));
  color*=1.-.13*overlapShade;
  color=min(color,vec3(.91));
  outColor=vec4(mix(12.92*color,1.055*pow(max(color,vec3(0.)),vec3(1./2.4))-.055,step(.0031308,color)),1.);
 }`;
  const vertex = `#version 300 es
 layout(location=0) in vec3 position;
 layout(location=1) in vec3 normal;
 out vec3 localPosition,localNormal;
 uniform mat3 worldRotation;
 void main(){
   localPosition=position;
   localNormal=normal;
   vec3 p=worldRotation*position;
   gl_Position=vec4(p.xy/2.86,-p.z/5.,1.);
 }`;

  function point(a,b) {
    const r=.36*(1+.035*Math.cos(3*b-2*a+.5));
    const major=2.16+r*Math.cos(b);
    return [major*Math.cos(a),major*Math.sin(a),.74*r*Math.sin(b)];
  }
  function mesh() {
    const rows=96, cols=320, tau=2*Math.PI, positions=[], elements=[];
    for(let j=0;j<=rows;j++) for(let i=0;i<=cols;i++) {
      const a=tau*i/cols,b=tau*j/rows,p=point(a,b);
      const [x,y,z]=point(a+.0001,b).map((v,i)=>v-p[i]);
      const [s,t,u]=point(a,b+.0001).map((v,i)=>v-p[i]);
      const n=[y*u-z*t,z*s-x*u,x*t-y*s], length=Math.hypot(...n);
      positions.push(...p,...n.map(v=>v/length));
      const k=j*(cols+1)+i;
      if(i && j) elements.push(k-cols-2,k-cols-1,k,k-cols-2,k,k-1);
    }
    return [new Float32Array(positions),new Uint16Array(elements)];
  }
  const linear = hex => hex.slice(1).match(/../g).map(h => {
    const v=parseInt(h,16)/255;
    return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;
  });
  function renderer(canvas) {
    const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'low-power'});
    if(!gl) throw Error('WebGL2 unavailable');
    const program=gl.createProgram();
    for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
      const shader=gl.createShader(type);
      gl.shaderSource(shader,src);
      gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const [verts,indices]=mesh();
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,verts,gl.STATIC_DRAW);
    for(let i=0;i<2;i++){
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i,3,gl.FLOAT,false,24,i*12);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
    const loc=name=>gl.getUniformLocation(program,name);
    gl.uniform3fv(loc('referenceColors[0]'),palette.flatMap(linear));
    gl.uniform3fv(loc('pink'),linear('#e16b8c'));
    gl.uniform3fv(loc('purple'),linear('#493759'));
    for(const [k,v] of Object.entries({tubeRadius:.36,roughness:.55,gloss:.08,transmission:1})) gl.uniform1f(loc(k),v);
    const phase=loc('phase'),world=loc('worldRotation'),camera=loc('cameraLocal');
    gl.clearColor(1,1,1,1);
    gl.enable(gl.DEPTH_TEST);
    return (yaw,pitch,tint) => {
      const c=Math.cos(yaw),s=Math.sin(yaw),m=Math.cos(pitch),n=Math.sin(pitch);
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.uniformMatrix3fv(world,false,[c,n*s,-m*s, 0,m,n, s,-n*c,m*c]);
      gl.uniform3f(camera,-12*m*s,12*n,12*m*c);
      gl.uniform1f(phase,tint);
      gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
    };
  }
  // A complete local video remains playable on devices without WebGL.
  window.createMichizane = (holder,onLoss) => {
    const canvas=holder.querySelector('canvas');
    const draw=renderer(canvas);
    let yaw=0,pitch=0,phase=-.55,drag=null;
    const redraw=()=>draw(yaw,pitch,phase);
    const size=()=>{
      const n=Math.max(1,Math.min(1024,Math.round(holder.clientWidth*Math.min(devicePixelRatio,2))));
      if(canvas.width!==n) canvas.width=canvas.height=n;
      redraw();
    };
    size();
    const resize=new ResizeObserver(size);
    resize.observe(holder);
    canvas.addEventListener('webglcontextlost',()=>{ resize.disconnect(); onLoss(); },{once:true});
    canvas.addEventListener('pointerdown',e=>{
      if(!e.isPrimary || e.button!==0) return;
      drag={x:e.clientX,y:e.clientY,yaw,pitch};
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove',e=>{
      if(!drag || !e.isPrimary) return;
      yaw=drag.yaw+(e.clientX-drag.x)*.006;
      pitch=Math.max(-1.2,Math.min(1.2,drag.pitch+(e.clientY-drag.y)*.006));
      redraw();
    });
    canvas.addEventListener('lostpointercapture',()=>{drag=null;});
    return dt=>{
      const seconds=dt*6;
      if(!drag) yaw+=seconds*.025;
      phase+=seconds*.045;
      redraw();
    };
  };
})();
