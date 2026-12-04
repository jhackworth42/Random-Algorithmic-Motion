"""Render measured audio descriptors against the source recording.

All indicators use source time and extracted data. No musical grid, authored
left/right sweep, palette choreography, or synthetic beat events are used.
"""
from __future__ import annotations
import argparse
import hashlib
import json
import math
from pathlib import Path
import subprocess
import time

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT=Path(__file__).resolve().parent
BASE=ROOT.parent
W,H=1440,1080
BG=(5,8,12);FG=(234,240,247);MUTED=(144,159,178);DIM=(75,91,110)
GRID=(29,39,51);PANEL=(9,14,21)
COLORS=[(101,205,246),(248,179,107),(165,143,232),(119,208,165)]
SHORT={'rms_dbfs':'RMS','peak_dbfs':'Peak','lufs_momentary':'400 ms','lufs_shortterm':'3 seconds',
       'onset_flux':'All bands','bass_flux':'Bass','mid_flux':'Mid','high_flux':'High',
       'attack_rate_1s':'1-second rate','attack_rate_4s':'4-second rate',
       'centroid_hz':'Center','bandwidth_hz':'Spread','rolloff85_hz':'85% energy','rolloff95_hz':'95% energy',
       'stereo_balance':'R vs L','stereo_correlation':'Correlation','left_dbfs':'Left','right_dbfs':'Right',
       'side_energy_fraction':'Side share','mid_dbfs':'Mid','side_dbfs':'Side',
       'spectral_change_250ms':'250 ms','spectral_change_1s':'1 second','spectral_change_4s':'4 seconds',
       'harmonic_change_1s':'1 second','harmonic_change_4s':'4 seconds','recurrence_2_16s':'Recurrence',
       'key_template_score':'Match','key_template_margin':'Margin'}
for _b,_name in [('sub','Sub'),('bass','Bass'),('lowmid','Low mid'),('mid','Mid'),('uppermid','Upper mid'),('presence','Presence'),('brilliance','Brilliance'),('air','Air')]:
    SHORT['band_'+_b+'_db']=_name;SHORT['band_'+_b+'_share']=_name
FONT=Path('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf')
BOLD=Path('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf')
FONTS={n:ImageFont.truetype(str(FONT),n) for n in [10,11,12,13,14,15,16,18,20,22,25,28]}
BOLDS={n:ImageFont.truetype(str(BOLD),n) for n in [14,15,16,18,20,22,25,28]}


def text(d,xy,s,size=14,color=FG,bold=False,anchor=None):
    d.text(xy,str(s),font=(BOLDS if bold else FONTS)[size],fill=color,anchor=anchor)


def fmt(v,unit=''):
    if not np.isfinite(v):return '—'
    if unit.lower() in ['hz','bpm']:
        return f'{v/1000:.2f}k' if unit.lower()=='hz' and abs(v)>=1000 else f'{v:.1f}'
    if abs(v)>=100:return f'{v:.0f}'
    if abs(v)>=10:return f'{v:.1f}'
    return f'{v:.2f}'


def stamp(t):
    return f'{int(t)//60:02d}:{t%60:05.2f}'


def run(command):
    return subprocess.run(command,check=True,capture_output=True).stdout


def interp(times,values,t):
    if values.ndim==1:return float(np.interp(t,times,values))
    i=int(np.clip(np.searchsorted(times,t)-1,0,len(times)-2))
    u=float(np.clip((t-times[i])/max(times[i+1]-times[i],1e-9),0,1))
    return values[i]*(1-u)+values[i+1]*u


def gradient(a):
    """A fixed neutral-to-cyan display ramp, shared across heatmap frames."""
    a=np.clip(a,0,1)[...,None]
    lo=np.array([9,18,28]);hi=np.array([116,211,242])
    return np.uint8(lo+(hi-lo)*a**.8)


class Dataset:
    def __init__(self,path,catalog,audio):
        self.path=Path(path);self.catalog_path=Path(catalog);self.audio_path=Path(audio)
        self.data=dict(np.load(path,allow_pickle=False))
        self.catalog=json.loads(Path(catalog).read_text())
        self.meta=self.catalog.get('metadata',{})
        self.time=np.asarray(self.data['time'],float)
        self.keys=[str(k) for k in self.data['scalar_keys']]
        self.original_keys=self.keys.copy()
        self.values=np.asarray(self.data['scalar_values'],float)
        self.lookup={k:i for i,k in enumerate(self.keys)}
        self.specs={s['key']:s for s in self.catalog['scalars']}
        self.valid=np.asarray(self.data.get('scalar_valid',np.isfinite(self.values)),bool)
        self.duration=float(self.meta.get('duration',self.time[-1]+.02))
        self.sha=hashlib.sha256(self.path.read_bytes()).hexdigest()
        self.audio_sha=hashlib.sha256(self.audio_path.read_bytes()).hexdigest()
        raw=run(['ffmpeg','-v','error','-threads','1','-i',str(audio),'-ac','1','-ar','22050','-f','f32le','pipe:1'])
        self.pcm=np.frombuffer(raw,'<f4');self.sr=22050
        self.wave_limit=max(1.5,math.ceil(float(np.max(np.abs(self.pcm)))*4)/4)
        self.auxiliary_keys=[]
        if 'excerpt_pitch_time' in self.data:
            starts=self.data['excerpt_pitch_time'];ends=self.data['excerpt_pitch_end']
            ix=np.searchsorted(starts,self.time,side='right')-1;safe=np.clip(ix,0,len(starts)-1)
            valid=(ix>=0)&(self.time<ends[safe])
            for key,label,field,unit,domain in [
                ('legacy_folded_midi','Folded pitch-class candidate','excerpt_pitch_midi','MIDI',[66,77]),
                ('legacy_class_confidence','Pitch-class confidence','excerpt_pitch_confidence','score',[0,1]),
                ('legacy_octave_confidence','Octave confidence','excerpt_octave_confidence','score',[0,1])]:
                self.lookup[key]=len(self.keys);self.keys.append(key);self.auxiliary_keys.append(key)
                values=np.where(valid,self.data[field][safe],np.nan)
                self.values=np.column_stack([self.values,values]);self.valid=np.column_stack([self.valid,valid])
                self.specs[key]={'key':key,'label':label,'unit':unit,'display_range':domain,'kind':'estimate','sampling':'held','source_field':field}

    def has(self,k):return k in self.lookup
    def series(self,k):return self.values[:,self.lookup[k]]
    def value(self,k,t):
        if not self.has(k):return float('nan')
        if self.specs[k].get('sampling')=='held':
            starts=self.data['excerpt_pitch_time'];j=int(np.searchsorted(starts,t,side='right')-1)
            if j<0 or t>=self.data['excerpt_pitch_end'][j]:return float('nan')
            return float(self.data[self.specs[k]['source_field']][j])
        j=int(np.clip(np.searchsorted(self.time,t)-1,0,len(self.time)-2))
        if not self.valid[j:j+2,self.lookup[k]].all():return float('nan')
        return interp(self.time,self.series(k),t)

    def audio_valid(self,t):
        j=int(np.clip(np.searchsorted(self.time,t)-1,0,len(self.time)-2))
        return bool(np.asarray(self.data.get('valid_audio',np.ones(len(self.time),bool)))[j:j+2].all())

    def domain(self,keys):
        ranges=[]
        for key in keys:
            r=self.specs.get(key,{}).get('display_range')
            if isinstance(r,dict):r=[r.get('min'),r.get('max')]
            if r is not None and len(r)==2 and all(x is not None for x in r):ranges.append(r)
        if ranges:
            lo=min(r[0] for r in ranges);hi=max(r[1] for r in ranges)
        else:
            vals=np.concatenate([self.series(k) for k in keys])
            vals=vals[np.isfinite(vals)]
            lo,hi=np.quantile(vals,[.01,.99]) if len(vals) else (0,1)
        if hi<=lo:hi=lo+1
        return float(lo),float(hi)


GROUPS={
 'rhythm':[
 ('Signal level',['rms_dbfs','peak_dbfs'],'dBFS'),
 ('Perceptual loudness',['lufs_momentary','lufs_shortterm'],'LUFS'),
 ('Peak-to-average contrast',['crest_db'],'dB'),
 ('Level change',['level_slope_db_s'],'dB/s'),
 ('Local dynamic range',['level_range_2s_db'],'dB'),
 ('Envelope modulation',['envelope_modulation_1s'],'ratio'),
 ('Transient activity',['onset_flux','bass_flux','mid_flux','high_flux'],'flux'),
 ('Detected attack rate',['attack_rate_1s','attack_rate_4s'],'attacks/s'),
 ('Spacing between attacks',['io_interval_s'],'s'),
 ('Spacing regularity',['io_regularity'],'ratio'),
 ('Rhythm tempo hypothesis',['tempo_candidate_bpm'],'BPM'),
 ('Periodicity strength',['tempo_peak_strength'],'ratio'),
 ],
 'spectrum':[
 ('Spectral center / spread',['centroid_hz','bandwidth_hz'],'Hz'),
 ('Spectral roll-off',['rolloff85_hz','rolloff95_hz'],'Hz'),
 ('Strongest spectral peak',['dominant_frequency_hz'],'Hz'),
 ('Spectral flatness',['flatness'],'ratio'),
 ('Spectral entropy',['spectral_entropy'],'ratio'),
 ('Zero-crossing rate',['zero_crossing_rate'],'crossings/s'),
 ('Low-frequency band levels',['band_sub_db','band_bass_db','band_lowmid_db'],'dBFS'),
 ('Mid-frequency band levels',['band_mid_db','band_uppermid_db','band_presence_db'],'dBFS'),
 ('High-frequency band levels',['band_brilliance_db','band_air_db'],'dBFS'),
 ('Low-frequency power shares',['band_sub_share','band_bass_share','band_lowmid_share'],'fraction'),
 ('Mid-frequency power shares',['band_mid_share','band_uppermid_share','band_presence_share'],'fraction'),
 ('High-frequency power shares',['band_brilliance_share','band_air_share'],'fraction'),
 ],
 'space-structure':[
 ('Stereo balance / correlation',['stereo_balance','stereo_correlation'],'ratio'),
 ('Stereo side-energy share',['side_energy_fraction'],'fraction'),
 ('Left / right channel level',['left_dbfs','right_dbfs'],'dBFS'),
 ('Chroma concentration',['chroma_concentration'],'ratio'),
 ('Chroma entropy',['chroma_entropy'],'ratio'),
 ('Chroma change',['chroma_change'],'distance'),
 ('Key-template match',['key_template_score','key_template_margin'],'score'),
 ('Spectral change by timescale',['spectral_change_250ms','spectral_change_1s','spectral_change_4s'],'distance'),
 ('Harmonic change by timescale',['harmonic_change_1s','harmonic_change_4s'],'distance'),
 ('Similarity to recent past',['recurrence_2_16s'],'cosine'),
 ('Sustained / transient proxies',['harmonic_fraction','percussive_fraction'],'fraction'),
 ('Recurrence spacing',['recurrence_lag_s'],'s'),
 ],
 'additional':[
 ('Samples beyond digital full scale',['clipped_sample_fraction'],'fraction'),
 ('Spectral skewness',['spectral_skewness'],'moment'),
 ('Spectral kurtosis',['spectral_kurtosis'],'moment'),
 ('Concentration in strongest bin',['spectral_peak_share'],'fraction'),
 ('Tempo-candidate separation',['tempo_candidate_margin'],'correlation'),
 ('Mid / side channel level',['mid_dbfs','side_dbfs'],'dBFS'),
 ('Right-minus-left level',['stereo_level_difference_db'],'dB'),
 ('MFCC timbre encoding',[],''),
 ('Excerpt-only pitch estimate',['legacy_folded_midi'],'MIDI'),
 ('Pitch-estimate confidence',['legacy_class_confidence','legacy_octave_confidence'],'score'),
 ('Full-track recurrence map',[],''),
 ('Key-template correlations',[],''),
 ]
}

TITLES={'overview':'SOUND MEASUREMENTS','rhythm':'RHYTHM + DYNAMICS',
        'spectrum':'FREQUENCY + TEXTURE','space-structure':'SPACE + HARMONY + STRUCTURE',
        'additional':'ADDITIONAL MEASUREMENTS'}


class Dashboard:
    def __init__(self,ds,start,end,view='overview',window=8):
        self.ds=ds;self.start=start;self.end=end;self.view=view;self.window=window
        self.pages={};self.plotted=set()
        self.cards=[]
        rows=3 if view=='overview' else 4
        top=208;bottom=1024;gap=16;cw=(W-64-2*gap)//3;ch=(bottom-top-gap*(rows-1))//rows
        for r in range(rows):
            for c in range(3):self.cards.append((32+c*(cw+gap),top+r*(ch+gap),cw,ch))
        self.groups=[]
        if view!='overview':
            for name,keys,unit in GROUPS[view]:
                keys=[k for k in keys if ds.has(k)]
                self.groups.append((name,keys,unit))

    def box(self,d,rect,title,kind=''):
        x,y,w,h=rect;d.rectangle((x,y,x+w,y+h),fill=PANEL)
        text(d,(x+14,y+10),title,16,bold=True)
        if kind:text(d,(x+w-12,y+13),kind,10,MUTED,anchor='ra')

    def plot_rect(self,rect):
        x,y,w,h=rect;return (x+48,y+72,x+w-12,y+h-28)

    def trace_background(self,im,rect,title,keys,unit,start,end,domain=None):
        d=ImageDraw.Draw(im);kind='ESTIMATE' if any(self.ds.specs[k].get('kind') in ['estimate','inferred','proxy'] for k in keys) else ''
        self.box(d,rect,title,kind)
        if not keys:
            text(d,(rect[0]+14,rect[1]+70),'Not available in this analysis',13,MUTED);return None
        self.plotted.update(keys)
        x0,y0,x1,y1=self.plot_rect(rect);lo,hi=domain or self.ds.domain(keys)
        for u in [0,.5,1]:
            y=y1-u*(y1-y0);v=lo+u*(hi-lo)
            d.line((x0,y,x1,y),fill=GRID,width=1)
            text(d,(x0-6,y),fmt(v,unit),11,MUTED,anchor='rm')
        for t in np.linspace(start,end,3):
            x=x0+(t-start)/(end-start)*(x1-x0)
            d.line((x,y0,x,y1),fill=GRID,width=1)
            text(d,(x,y1+6),f'{t:.1f}',10,MUTED,anchor='ma')
        take=(self.ds.time>=start-.03)&(self.ds.time<=end+.03)
        ts=self.ds.time[take]
        if len(ts)>int(x1-x0)*2:
            indices=np.linspace(0,len(ts)-1,int(x1-x0)*2).astype(int);ts=ts[indices]
        else:indices=None
        labels=[]
        for j,k in enumerate(keys):
            if self.ds.specs[k].get('sampling')=='held':
                for a,b,v in zip(self.ds.data['excerpt_pitch_time'],self.ds.data['excerpt_pitch_end'],self.ds.data[self.ds.specs[k]['source_field']]):
                    if b<start or a>end:continue
                    xa=x0+(max(a,start)-start)/(end-start)*(x1-x0);xb=x0+(min(b,end)-start)/(end-start)*(x1-x0)
                    yy=y1-np.clip((v-lo)/(hi-lo),0,1)*(y1-y0)
                    d.line((xa,yy,xb,yy),fill=COLORS[j%4],width=2)
                continue
            values=self.ds.series(k)[take];valid=self.ds.valid[take,self.ds.lookup[k]]
            if indices is not None:values=values[indices];valid=valid[indices]
            points=[]
            for t,v,ok in zip(ts,values,valid):
                if ok and np.isfinite(v):
                    points.append((float(np.clip(x0+(t-start)/(end-start)*(x1-x0),x0,x1)),float(np.clip(y1-(v-lo)/(hi-lo)*(y1-y0),y0,y1))))
                else:
                    if len(points)>1:d.line(points,fill=COLORS[j%4],width=2)
                    points=[]
            if len(points)>1:d.line(points,fill=COLORS[j%4],width=2)
            labels.append((k,COLORS[j%4]))
        return {'rect':rect,'plot':(x0,y0,x1,y1),'keys':keys,'unit':unit,'domain':(lo,hi),'start':start,'end':end}

    def trace_live(self,d,p,t):
        if p is None:return
        x0,y0,x1,y1=p['plot'];lo,hi=p['domain'];x=x0+(t-p['start'])/(p['end']-p['start'])*(x1-x0)
        d.line((x,y0,x,y1),fill=FG,width=1)
        rx,ry,rw,rh=p['rect'];keys=p['keys']
        # Separate current values identify each colored series without a legend
        # repeated down the plot. They remain raw units, never panel-normalized.
        available=rw-28;slot=available/max(1,len(keys))
        for j,k in enumerate(keys):
            val=self.ds.value(k,t);lab=SHORT.get(k,self.ds.specs[k].get('short_label',self.ds.specs[k].get('label',k)))
            if 'recurrence_2_16s' in keys and k in ['spectral_change_1s','harmonic_change_1s']:
                lab='Spectrum (1s)' if k=='spectral_change_1s' else 'Harmony (1s)'
            maxchars=min(29,max(8,int(slot/6.4)-1))
            if len(lab)>maxchars:lab=lab[:maxchars-1]+'…'
            text(d,(rx+14+j*slot,ry+33),lab,12,COLORS[j%4])
            text(d,(rx+14+j*slot,ry+50),f'{fmt(val,p["unit"])} {p["unit"]}',13,FG)
            if np.isfinite(val):
                y=float(np.clip(y1-(val-lo)/(hi-lo)*(y1-y0),y0,y1))
                d.ellipse((x-3,y-3,x+3,y+3),fill=COLORS[j%4])

    def waveform(self,im,start,end):
        d=ImageDraw.Draw(im);x0,x1=32,W-32;y0,y1=103,164;mid=(y0+y1)/2
        for px in range(x1-x0):
            a=int((start+(end-start)*px/(x1-x0))*self.ds.sr)
            b=int((start+(end-start)*(px+1)/(x1-x0))*self.ds.sr)
            values=self.ds.pcm[max(a,0):min(max(a+1,b),len(self.ds.pcm))]
            if len(values):
                hi=values.max()/self.ds.wave_limit;lo=values.min()/self.ds.wave_limit
                d.line((x0+px,mid-hi*(y1-y0)/2,x0+px,mid-lo*(y1-y0)/2),fill=(95,113,136))
        text(d,(x0,84),f'Waveform · fixed ±{self.ds.wave_limit:g} digital amplitude',11,MUTED)
        text(d,(x1,84),'Ticks = detected attack candidates',11,MUTED,anchor='ra')
        for t in np.linspace(start,end,5):
            x=x0+(t-start)/(end-start)*(x1-x0)
            text(d,(x,174),stamp(t),11,MUTED,anchor='ma')
        onsets=self.ds.data.get('onsets_time',[])
        for t in onsets:
            if start<=t<end:
                x=x0+(t-start)/(end-start)*(x1-x0);d.line((x,164,x,169),fill=(142,177,197))

    def image_panel(self,im,rect,title,arr,times,ys,start,end,ylabels=None,limits=(0,1),valid=None):
        d=ImageDraw.Draw(im);self.box(d,rect,title)
        x0,y0,x1,y1=self.plot_rect(rect)
        # Array is time x channel; interpolate time onto the visible x pixels.
        xs=np.linspace(start,end,int(x1-x0)+1)
        a=np.asarray(arr,float)
        vals=np.stack([np.interp(xs,times,a[:,j]) for j in range(a.shape[1])])
        vals=(vals-limits[0])/max(limits[1]-limits[0],1e-9)
        if valid is None:
            valid=np.interp(times,self.ds.time,np.asarray(self.ds.data.get('valid_audio',np.ones(len(self.ds.time))),float))>.999
        available=np.interp(xs,times,np.asarray(valid,float))>.999
        vals[:,~available]=0
        heat=Image.fromarray(gradient(vals[::-1])).resize((int(x1-x0)+1,int(y1-y0)+1),Image.Resampling.BILINEAR)
        im.paste(heat,(int(x0),int(y0)));d=ImageDraw.Draw(im)
        for pos,label in (ylabels or [(0,fmt(ys[0])),(.5,fmt(ys[len(ys)//2])),(1,fmt(ys[-1]))]):
            text(d,(x0-6,y1-pos*(y1-y0)),label,10,MUTED,anchor='rm')
        for tt in np.linspace(start,end,3):
            x=x0+(tt-start)/(end-start)*(x1-x0);text(d,(x,y1+6),f'{tt:.1f}',10,MUTED,anchor='ma')
        return {'rect':rect,'plot':(x0,y0,x1,y1),'start':start,'end':end,'heat':True}

    def page(self,index):
        if index in self.pages:return self.pages[index]
        start=self.start+index*self.window;end=min(start+self.window,self.end)
        im=Image.new('RGB',(W,H),BG);d=ImageDraw.Draw(im)
        text(d,(32,22),'AERODYNAMIC / '+TITLES[self.view],25,bold=True)
        text(d,(32,59),'Recording → measurements · fixed full-track scales · no authored movement',13,MUTED)
        text(d,(W-32,65),'RAW AUDIO + OFFLINE ESTIMATES',11,MUTED,anchor='ra')
        self.waveform(im,start,end)
        plots=[]
        if self.view!='overview':
            for i,(rect,(title,keys,unit)) in enumerate(zip(self.cards,self.groups)):
                if self.view=='additional' and i==7:
                    raw=self.ds.data['mfcc'];valid=np.asarray(self.ds.data['valid_audio'],bool)
                    mu=np.mean(raw[valid],axis=0);sd=np.maximum(np.std(raw[valid],axis=0),1e-9)
                    a=(raw-mu)/sd
                    p=self.image_panel(im,rect,title,a,self.ds.data['mfcc_time'],np.arange(13),start,end,[(0,'0'),(.5,'6'),(1,'12')],(-3,3),valid)
                    p['caption']='Per coefficient: full-track z-score −3 to +3';plots.append(p)
                elif self.view=='additional' and i==10:
                    d=ImageDraw.Draw(im);self.box(d,rect,title);x0,y0,x1,y1=self.plot_rect(rect)
                    matrix=self.ds.data['structure_similarity'];mask=np.asarray(self.ds.data['structure_valid'],bool)
                    matrix=np.where(mask[:,None]&mask[None,:],matrix,0)
                    heat=Image.fromarray(gradient(matrix[::-1])).resize((int(x1-x0)+1,int(y1-y0)+1),Image.Resampling.BILINEAR)
                    im.paste(heat,(int(x0),int(y0)));d=ImageDraw.Draw(im)
                    text(d,(rect[0]+14,rect[1]+35),'Cosine similarity · both axes = source seconds',11,MUTED)
                    text(d,(x0,y1+5),'0',10,MUTED);text(d,(x1,y1+5),f'{self.ds.duration:.0f}s',10,MUTED,anchor='ra')
                    plots.append({'similarity':True,'rect':rect,'plot':(x0,y0,x1,y1)})
                elif self.view=='additional' and i==11:
                    p=self.image_panel(im,rect,title,self.ds.data['key_scores'],self.ds.time,np.arange(24),start,end,[(0,'Cmaj'),(.5,'Cmin'),(1,'Bmin')],(-1,1))
                    p['caption']='16-second context · hypotheses, not key truth';plots.append(p)
                else:plots.append(self.trace_background(im,rect,title,keys,unit,start,end))
        else:
            r=self.cards
            plots.append(self.trace_background(im,r[0],'01  SIGNAL LEVEL',['rms_dbfs','peak_dbfs'],'dBFS',start,end,(-70,self.ds.domain(['peak_dbfs'])[1])))
            p=self.trace_background(im,r[1],'02  TRANSIENT ACTIVITY',['onset_flux'],'flux',start,end)
            if p is not None:p['attack_rate']=True
            plots.append(p)
            d=ImageDraw.Draw(im);self.box(d,r[2],'03  FREQUENCY-BAND LEVELS');plots.append({'bars':'bands','rect':r[2]})
            self.box(d,r[3],'04  SPECTRAL SHAPE');plots.append({'spectrum':True,'rect':r[3]})
            plots.append(self.trace_background(im,r[4],'05  SOUND TEXTURE',['flatness','spectral_entropy'],'ratio',start,end,(0,1)))
            plots.append(self.trace_background(im,r[5],'06  STEREO RELATION',['stereo_balance','stereo_correlation','side_energy_fraction'],'ratio',start,end,(-1,1)))
            d=ImageDraw.Draw(im);self.box(d,r[6],'07  PITCH-CLASS ENERGY');plots.append({'bars':'chroma','rect':r[6]})
            if 'rhythm_map' in self.ds.data:
                p=self.image_panel(im,r[7],'08  RHYTHM PERIODICITY',self.ds.data['rhythm_map'],self.ds.data['rhythm_time'],self.ds.data['rhythm_bpm'],start,end,limits=(0,1),valid=self.ds.data['rhythm_valid']);p['rhythm']=True;plots.append(p)
            else:plots.append(None)
            plots.append(self.trace_background(im,r[8],'09  CHANGE / RECURRENCE',[k for k in ['spectral_change_1s','harmonic_change_1s','recurrence_2_16s'] if self.ds.has(k)],'score',start,end,(0,1)))
        d=ImageDraw.Draw(im)
        text(d,(32,1048),'Signal descriptors ≠ isolated instruments or verified transcription. Window-centered analysis; quiet regions masked.',12,MUTED)
        self.pages[index]=(im,plots,start,end)
        return self.pages[index]

    def bar_live(self,d,p,t):
        rect=p['rect'];x,y,w,h=rect
        if p['bars']=='bands':
            a=interp(self.ds.time,self.ds.data['bands_db'],t);labels=['Sub','Bass','Low mid','Mid','Upper','Presence','Brill.','Air'];lo,hi=-70,0
            text(d,(x+14,y+35),'Absolute band power · dBFS',12,MUTED)
        else:
            a=interp(self.ds.time,self.ds.data['chroma'],t);labels=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];lo,hi=0,1
            text(d,(x+14,y+35),'Spectral pitch classes · harmonics included',12,MUTED)
        bx=x+18;by=y+71;bottom=y+h-35;bw=(w-36)/len(a)
        available=self.ds.audio_valid(t)
        for i,v in enumerate(a):
            xx=bx+i*bw;top=bottom-np.clip((v-lo)/(hi-lo),0,1)*(bottom-by)
            d.rectangle((xx+2,by,xx+bw-3,bottom),fill=(19,29,40))
            if available:d.rectangle((xx+2,top,xx+bw-3,bottom),fill=COLORS[0])
            text(d,(xx+bw/2,bottom+8),labels[i],10,MUTED,anchor='ma')
        if p['bars']=='chroma':
            pc=int(np.argmax(a));text(d,(x+w-14,y+56),f'Largest class: {labels[pc]} · {a[pc]:.2f} share' if available and a.sum()>0 else 'Quiet / unavailable',11,MUTED,anchor='ra')
        else:
            text(d,(x+w-14,y+56),'Fixed −70 to 0 dBFS',11,MUTED,anchor='ra')

    def spectrum_live(self,d,p,t):
        x,y,w,h=p['rect'];x0=x+48;x1=x+w-12;y0=y+70;y1=y+h-35
        f=self.ds.data['spectrum_hz'];a=interp(self.ds.data['spectrum_time'],self.ds.data['spectrum_db'],t)
        lo,hi=-110,0
        for v in [-110,-55,0]:
            yy=y1-(v-lo)/(hi-lo)*(y1-y0);d.line((x0,yy,x1,yy),fill=GRID,width=1);text(d,(x0-6,yy),v,10,MUTED,anchor='rm')
        xs=x0+(np.log(np.maximum(f,20))-np.log(20))/(np.log(20000)-np.log(20))*(x1-x0)
        pts=[(float(np.clip(xx,x0,x1)),float(y1-np.clip((v-lo)/(hi-lo),0,1)*(y1-y0))) for xx,v in zip(xs,a)]
        if self.ds.audio_valid(t):d.line(pts,fill=COLORS[0],width=2)
        for ff in [20,200,2000,20000]:
            xx=x0+(np.log(ff)-np.log(20))/(np.log(20000)-np.log(20))*(x1-x0);text(d,(xx,y1+8),fmt(ff,'Hz'),10,MUTED,anchor='ma')
        c=self.ds.value('centroid_hz',t);roll=self.ds.value('rolloff85_hz',t)
        text(d,(x+14,y+35),f'Center {fmt(c,"Hz")} Hz · 85% roll-off {fmt(roll,"Hz")} Hz',12,MUTED)
        text(d,(x+14,y+53),'Log frequency · power density (dBFS/Hz)',11,MUTED)
        if np.isfinite(c):
            xx=x0+(np.log(max(c,20))-np.log(20))/(np.log(20000)-np.log(20))*(x1-x0);d.line((xx,y0,xx,y1),fill=COLORS[1],width=1)

    def render(self,t):
        index=min(math.ceil((self.end-self.start)/self.window)-1,max(0,int((t-self.start)/self.window)))
        base,plots,start,end=self.page(index);im=base.copy();d=ImageDraw.Draw(im)
        text(d,(W-32,25),stamp(t),22,FG,anchor='ra')
        wx=32+(t-start)/(end-start)*(W-64);d.line((wx,99,wx,171),fill=FG,width=2)
        for p in plots:
            if p is None:continue
            if 'bars' in p:self.bar_live(d,p,t)
            elif 'spectrum' in p:self.spectrum_live(d,p,t)
            elif 'similarity' in p:
                x0,y0,x1,y1=p['plot'];xx=x0+t/self.ds.duration*(x1-x0);yy=y1-t/self.ds.duration*(y1-y0)
                d.line((xx,y0,xx,y1),fill=FG,width=1);d.line((x0,yy,x1,yy),fill=FG,width=1)
            elif p.get('heat'):
                x0,y0,x1,y1=p['plot'];xx=x0+(t-start)/(end-start)*(x1-x0);d.line((xx,y0,xx,y1),fill=FG,width=1)
                if p.get('rhythm'):
                    x,y,w,h=p['rect'];v=self.ds.value('tempo_candidate_bpm',t);strength=self.ds.value('tempo_peak_strength',t)
                    text(d,(x+14,y+35),f'Candidate {fmt(v,"BPM")} BPM · strength {fmt(strength)}',12,MUTED)
                    text(d,(x+14,y+52),'Periodicity hypothesis; half/double ambiguity',11,MUTED)
                if p.get('caption'):
                    x,y,w,h=p['rect'];text(d,(x+14,y+35),p['caption'],11,MUTED)
            else:
                self.trace_live(d,p,t)
                if p.get('attack_rate'):
                    x,y,w,h=p['rect'];v=self.ds.value('attack_rate_1s',t)
                    text(d,(x+w-14,y+50),f'{fmt(v)} attacks/s',13,FG,anchor='ra')
        return im


def full_summary(ds,destination):
    """A static whole-recording view using the same physical scales."""
    db=Dashboard(ds,0,ds.duration,'overview',window=ds.duration)
    im=Image.new('RGB',(W,H),BG);d=ImageDraw.Draw(im)
    text(d,(32,22),'AERODYNAMIC / FULL-TRACK MEASUREMENT MAP',25,bold=True)
    text(d,(32,60),f'{ds.duration:.2f} seconds · all panels use recording time · excerpt highlighted at 62.77–78.40 s',13,MUTED)
    db.waveform(im,0,ds.duration);r=db.cards
    db.trace_background(im,r[0],'SIGNAL LEVEL',['rms_dbfs','peak_dbfs'],'dBFS',0,ds.duration,(-70,ds.domain(['peak_dbfs'])[1]))
    db.trace_background(im,r[1],'ATTACK RATE',['attack_rate_1s','attack_rate_4s'],'attacks/s',0,ds.duration)
    db.image_panel(im,r[2],'FREQUENCY BANDS',ds.data['bands_db'],ds.time,np.arange(8),0,ds.duration,[(0,'Sub'),(.5,'Mid'),(1,'Air')],(-70,0))
    db.trace_background(im,r[3],'SPECTRAL BRIGHTNESS',['centroid_hz','rolloff85_hz'],'Hz',0,ds.duration)
    db.trace_background(im,r[4],'SOUND TEXTURE',['flatness','spectral_entropy'],'ratio',0,ds.duration,(0,1))
    db.trace_background(im,r[5],'STEREO RELATION',['stereo_balance','stereo_correlation'],'ratio',0,ds.duration,(-1,1))
    db.image_panel(im,r[6],'PITCH-CLASS ENERGY',ds.data['chroma'],ds.time,np.arange(12),0,ds.duration,[(0,'C'),(.5,'F#'),(1,'B')],(0,1))
    db.image_panel(im,r[7],'RHYTHM PERIODICITY',ds.data['rhythm_map'],ds.data['rhythm_time'],ds.data['rhythm_bpm'],0,ds.duration,limits=(0,1))
    db.trace_background(im,r[8],'CHANGE / RECURRENCE',['spectral_change_1s','harmonic_change_1s','recurrence_2_16s'],'score',0,ds.duration,(0,1))
    d=ImageDraw.Draw(im)
    legend_sets={0:(['rms_dbfs','peak_dbfs'],'dBFS'),1:(['attack_rate_1s','attack_rate_4s'],'attacks/s'),
                 3:(['centroid_hz','rolloff85_hz'],'Hz'),4:(['flatness','spectral_entropy'],'ratio'),
                 5:(['stereo_balance','stereo_correlation'],'ratio'),
                 8:(['spectral_change_1s','harmonic_change_1s','recurrence_2_16s'],'score')}
    for i,(keys,unit) in legend_sets.items():
        x,y,w,h=r[i];slot=(w-28)/len(keys)
        for j,k in enumerate(keys):
            label=SHORT.get(k,ds.specs[k].get('label',k))
            if i==8 and k!='recurrence_2_16s':label='Spectrum (1s)' if k=='spectral_change_1s' else 'Harmony (1s)'
            maxchars=max(10,int(slot/6.5)-1)
            if len(label)>maxchars:label=label[:maxchars-1]+'…'
            text(d,(x+14+j*slot,y+34),label,12,COLORS[j%4]);text(d,(x+14+j*slot,y+51),unit,11,MUTED)
    for rect in r:
        x0,y0,x1,y1=db.plot_rect(rect)
        for t in [62.7744,78.399648]:
            xx=x0+t/ds.duration*(x1-x0);d.line((xx,y0,xx,y1),fill=(233,199,138),width=1)
    text(d,(32,1048),'Fixed scales preserve real quiet/loud and low/high differences. These are descriptors and estimates, not a verified transcription.',12,MUTED)
    im.save(destination)


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--features',type=Path,default=ROOT/'features.npz')
    p.add_argument('--catalog',type=Path,default=ROOT/'feature-catalog.json')
    p.add_argument('--audio',type=Path,default=BASE/'upload/02 Aerodynamic.mp3')
    p.add_argument('--out',type=Path,required=True)
    p.add_argument('--view',choices=list(TITLES),default='overview')
    p.add_argument('--category',choices=['rhythm','spectrum','space-structure','additional'])
    p.add_argument('--start',type=float,default=62.7744);p.add_argument('--end',type=float,default=78.399648)
    p.add_argument('--fps',type=int,default=30);p.add_argument('--window',type=float,default=8)
    p.add_argument('--maxrate',default='3M');p.add_argument('--still',type=float)
    p.add_argument('--full-summary',action='store_true')
    a=p.parse_args();a.out.parent.mkdir(parents=True,exist_ok=True)
    ds=Dataset(a.features,a.catalog,a.audio)
    if a.full_summary:
        full_summary(ds,a.out);print(json.dumps({'summary':str(a.out.resolve())}));return
    if a.category:a.view=a.category
    end=min(a.end,ds.duration);db=Dashboard(ds,a.start,end,a.view,a.window)
    if a.still is not None:
        db.render(a.still).save(a.out);print(json.dumps({'still':str(a.out.resolve())}));return
    count=math.ceil((end-a.start)*a.fps-1e-7);duration=count/a.fps
    silent=a.out.with_name(a.out.stem+'-silent.mp4');poster=a.out.with_suffix('.png')
    enc=subprocess.Popen(['ffmpeg','-y','-v','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}',
        '-framerate',str(a.fps),'-i','pipe:0','-an','-c:v','libx264','-preset','fast','-crf','23',
        '-maxrate',a.maxrate,'-bufsize','6M','-threads','2','-pix_fmt','yuv420p','-movflags','+faststart',str(silent)],stdin=subprocess.PIPE)
    began=time.monotonic()
    for i in range(count):
        im=db.render(a.start+i/a.fps);enc.stdin.write(im.tobytes())
        if i==min(count-1,round(1.5*a.fps)):im.save(poster)
        if i%300==0:print(json.dumps({'view':a.view,'frame':i,'count':count,'elapsed':round(time.monotonic()-began,1)}),flush=True)
    enc.stdin.close()
    if enc.wait()!=0:raise RuntimeError('Video encoding failed')
    samples=round(duration*44100)
    af=f'atrim=start={a.start}:end={end},asetpts=PTS-STARTPTS,apad,atrim=end_sample={samples}'
    subprocess.run(['ffmpeg','-y','-v','error','-i',str(silent),'-i',str(a.audio),'-filter_complex',f'[1:a]{af}[a]',
        '-map','0:v:0','-map','[a]','-c:v','copy','-c:a','aac','-b:a','160k','-ar','44100','-movflags','+faststart',str(a.out)],check=True)
    silent.unlink()
    metadata={'schema_version':1,'view':a.view,'source_start':a.start,'source_end':end,'fps':a.fps,'frames':count,
        'encoded_duration':duration,'dimensions':[W,H],'audio_sha256':ds.audio_sha,'features_sha256':ds.sha,
        'catalog_sha256':hashlib.sha256(a.catalog.read_bytes()).hexdigest(),'audio_trim_filter':af,
        'frame_rule':'source_time = source_start + frame_index / fps','frame_source_times':[a.start+i/a.fps for i in range(count)],
        'plotted_scalars':sorted(k for k in db.plotted if k in ds.original_keys),
        'live_readout_scalars':['attack_rate_1s','centroid_hz','rolloff85_hz','tempo_candidate_bpm','tempo_peak_strength'] if a.view=='overview' else [],
        'auxiliary_excerpt_estimates':sorted(k for k in db.plotted if k in ds.auxiliary_keys),
        'matrix_views':['bands_db','spectrum_db','chroma','rhythm_map'] if a.view=='overview' else ['mfcc','structure_similarity','key_scores'] if a.view=='additional' else [],
        'waveform_fixed_amplitude_range':[-ds.wave_limit,ds.wave_limit],
        'scale_rule':'Explicit full-recording catalog display ranges or stated fixed physical bounds; never excerpt min/max normalization.',
        'quiet_rule':'scalar_valid masks invalid values; no fabricated value in quiet/undefined frames.',
        'render_seconds':round(time.monotonic()-began,2),'bytes':a.out.stat().st_size}
    a.out.with_suffix('.json').write_text(json.dumps(metadata,indent=2)+'\n')
    print(json.dumps({'finished':str(a.out.resolve()),'frames':count,'bytes':a.out.stat().st_size,'seconds':metadata['render_seconds']}),flush=True)


if __name__=='__main__':main()
