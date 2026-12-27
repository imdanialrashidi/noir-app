#version 300 es
precision highp float;
precision highp int;
uniform sampler2D photo;
uniform vec2 dim, center;
out vec4 result;
// PARAMS

float unit(float x){return clamp(x,0.,1.);}
float ease(float x){return smoothstep(0.,1.,x);}
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
vec3 linearRGB(vec3 c){
  return mix(pow((c+.055)/1.055,vec3(2.4)),c/12.92,lessThanEqual(c,vec3(.04045)));
}
vec3 encode(vec3 c){
  return mix(1.055*pow(c,vec3(1./2.4))-.055,12.92*c,lessThanEqual(c,vec3(.0031308)));
}
vec3 gamut(vec3 c){
  float y=lum(c), mid=unit(y);
  vec3 d=c-y;
  float hi=max(max(d.r,d.g),d.b),lo=-min(min(d.r,d.g),d.b);
  return clamp(mid+d*min(1.,min(hi>1e-6?(1.-mid)/hi:1.,lo>1e-6?mid/lo:1.)),0.,1.);
}
vec3 hsl(vec3 c){
  float hi=max(max(c.r,c.g),c.b),lo=min(min(c.r,c.g),c.b);
  float d=hi-lo,l=(hi+lo)*.5;
  if(d<1e-6)return vec3(0,0,l);
  float h=hi==c.r?(c.g-c.b)/d:hi==c.g?2.+(c.b-c.r)/d:4.+(c.r-c.g)/d;
  return vec3(mod(h*60.,360.),unit(d/max(1e-6,1.-abs(2.*l-1.))),l);
}
vec3 rgb(float h,float s,float l){
  vec3 k=mod(vec3(0,8,4)+h/30.,12.);
  return l-s*min(l,1.-l)*clamp(min(k-3.,9.-k),-1.,1.);
}
float curve(float x,vec3 offsets){
  vec3 t=abs(4.*x-vec3(1,2,3)),a=max(vec3(0),2.-t);
  vec3 basis=mix(a*a*a,4.+t*t*(3.*t-6.),lessThan(t,vec3(1)));
  return x+dot(offsets,basis)*x*(1.-x)*(.8/6.);
}
float hashNoise(uvec2 p,uint seed){
  uint n=p.x*0x9e3779b9u ^ p.y*0x85ebca6bu ^ seed;
  n=(n^(n>>16))*0x7feb352du;
  n=(n^(n>>15))*0x846ca68bu;
  return float(n^(n>>16))/4294967295.-.5;
}
vec3 grade(float angle,float color,float level,float blend){
  vec3 hue=rgb(angle*100.,1.,.5);
  return ((hue-lum(hue))*color*.32+level*.16)*(1.+blend);
}
void main(){
  vec2 pos=vec2(gl_FragCoord.x,dim.y-gl_FragCoord.y),uv=pos/dim;
  vec4 pixel=textureLod(photo,uv,0.);
  vec3 c=pixel.rgb,hs=hsl(c);
  float orig=lum(c);
  float warm=ease(1.-abs(mod(hs.x+152.,360.)-180.)/43.)*ease(hs.y*6.)*ease(hs.z*14.)*ease((1.-hs.z)*10.);
  float guard=(skin+(1.-skin)*cinematic_skin*.8)*warm;
  vec2 offset=(uv-center)/vec2(.46,.62);
  float focus=ease((1.-dot(offset,offset))*1.65);
  float fine=0.,scale=clamp(max(dim.x,dim.y)/3200.,.15,3.);
  if(texture_amount!=0. || sharpen+smart_sharpen+luma+chroma+dark_noise>0.){
    float radius=max(1.,round(scale*1.3)),weights=0.;
    vec3 sum=vec3(0);
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
      vec4 a=textureLod(photo,uv+vec2(x,y)*radius/dim,0.);
      float diff=lum(a.rgb)-orig;
      float weight=a.a/(1.+diff*diff*(180.+160.*edge));
      sum+=a.rgb*weight; weights+=weight;
    }
    vec3 avg=weights>0.?sum/weights:c;
    float d=orig-lum(avg);
    float mask=ease((abs(d)-.004-.004*masking)*55.)*ease(orig*5.);
    fine=clamp(d,-.06,.06)*((sharpen*2.+texture_amount)*mask-min(texture_amount,0.)*(mask-1.))
       - d*unit(luma+dark_noise*pow(1.-unit(orig),3.))*(1.-mask*(.6+.4*detail));
    fine+=smart_sharpen*mask*(1.-ease((abs(d)-.055)*14.))*clamp(d,-.035,.035)*(1.-.8*warm);
    c+=chroma*(avg-c+d);
  }
  float lod=max(0.,log2(max(dim.x,dim.y)/180.));
  float avg=lum(textureLod(photo,uv,lod).rgb);
  float localTone=adaptive_hdr*((.5-avg)*1.25+clamp(orig-avg,-.1,.1)*.9);
  fine+=clarity*clamp(orig-avg,-.1,.1)*.7;
  float glow=ease((avg-.58)*2.5)*(1.-orig)*.32;
  if(depth_blur>0.){
    float blur=depth_blur*(1.-focus);
    vec4 bg=textureLod(photo,uv,lod+1.+depth_blur*2.);
    c=mix(c,bg.rgb,blur*bg.a);
    fine*=1.-blur;
  }

  float gain=exp2(exposure*100.)*(1.+vignette*.85*ease(dot(uv-.5,uv-.5)*(2.1-feather)));
  vec3 boost=gain*(1.+vec3(.34*temperature,-.24*tint,-.34*temperature)*(1.-guard*.55));
  vec3 a=linearRGB(clamp(c,0.,1.))*boost;
  vec3 shoulder=.26*sqrt(clamp(boost-1.,0.,1.));
  c=encode(mix(a,1.-shoulder*shoulder/max(a-1.+2.*shoulder,vec3(1e-7)),greaterThan(a,1.-shoulder)));
  float y0=lum(c),m=unit(y0),bell=m*(1.-m),m3=m*m*m,b3=pow(1.-m,3.);
  float target=m+bell*((contrast*1.6+dehaze)*(m-.5)+brightness*.75+shadows*b3+highlights*m3
    +whites*m3*m3+blacks*b3*b3+localTone+subject_pop*((focus-.5)*.76+(m-.5)*(focus-.4)*.7)
    +cinematic_skin*warm*.17+film*(m-.5)*.45);
  target=curve(pow(unit(target),exp2(-gamma)),vec3(master_low,master_mid,master_high))
    +black_point*.12*(1.-m)+white_point*.12*m+fade*.21*(1.-m)*(1.-m)
    +fine*(1.-guard*.75)*ease((1.-m)*6.);
  hs=hsl(gamut(target+(c-y0)));

  const float stops[9]=float[9](0.,30.,60.,120.,180.,240.,280.,320.,360.);
  vec3 mixer[8]=vec3[8](
    vec3(red_hue,red_sat,red_lum),vec3(orange_hue,orange_sat,orange_lum),
    vec3(yellow_hue,yellow_sat,yellow_lum),vec3(green_hue,green_sat,green_lum),
    vec3(aqua_hue,aqua_sat,aqua_lum),vec3(blue_hue,blue_sat,blue_lum),
    vec3(purple_hue,purple_sat,purple_lum),vec3(magenta_hue,magenta_sat,magenta_lum));
  int index=0;
  for(int i=1;i<8;i++)if(hs.x>stops[i])index=i;
  vec3 band=mix(mixer[index],mixer[(index+1)%8],smoothstep(stops[index],stops[index+1],hs.x));
  float strength=1.-guard*.78;
  float adj=saturation+vibrance*(1.-hs.y)+band.y;
  c=rgb(hs.x+band.x*45.*strength,unit(hs.y*(1.+adj*strength)),unit(hs.z+band.z*hs.z*(1.-hs.z)*ease(hs.y*6.)));
  vec3 z=clamp(m+vec3(shadow_balance,mid_balance,light_balance)*.25,0.,1.);
  c+=strength*(.28+2.88*bell)*(
    grade(shadow_angle,shadow_color,shadow_level,shadow_blend)*(1.-z.x)*(1.-z.x)
    +grade(mid_angle,mid_color,mid_level,mid_blend)*4.*z.y*(1.-z.y)
    +grade(light_angle,light_color,light_level,light_blend)*z.z*z.z);
  c+=cinematic_skin*warm*bell*(vec3(.08,.025,-.05)-(c-m)*.32)
    +film*(b3*vec3(.025,.034,.055)-m3*vec3(.012,.025,.057));
  uint cell=uint(max(1.,round((1.7+size*1.5)*scale)));
  float noise=(grain+film*.16)*mix(hashNoise(uvec2(pos)/cell,0u),hashNoise(uvec2(pos),7919u),.5+roughness*.45)*(.025+.39*bell);
  c=vec3(curve(unit(c.r),vec3(red_low,red_mid,red_high)),
         curve(unit(c.g),vec3(green_low,green_mid,green_high)),
         curve(unit(c.b),vec3(blue_low,blue_mid,blue_high)))
    +glow*(bloom+halation*vec3(1,.28,.08))+noise;
  if(mono>0.)c=mix(c,encode(vec3(lum(linearRGB(clamp(c,0.,1.))))),mono);
  result=vec4(gamut(c),pixel.a);
}
