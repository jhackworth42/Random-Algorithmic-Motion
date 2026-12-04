"""Broad, rendering-independent measurements of one complete stereo recording.

The analysis contains no A/B phrase schedule and no assumed beat grid. It keeps
raw units, masks, and explicit window support. Centered windows make this an
offline diagnostic, not a promise of zero-latency live tracking.
"""
from __future__ import annotations
import argparse
import hashlib
import json
import math
from pathlib import Path
import subprocess
import time as clock

import numpy as np
from scipy import signal, ndimage
from scipy.fft import dct, rfft, irfft

ROOT = Path(__file__).resolve().parent
SR = 44100
HOP = 882
NFFT = 4096
FAST_HOP = 441
FAST_NFFT = 1024
EPS = 1e-18
NOTES = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B']
BANDS = [
    ('sub','Sub bass',20,60), ('bass','Bass',60,160),
    ('lowmid','Low mids',160,400), ('mid','Mids',400,1000),
    ('uppermid','Upper mids',1000,2500), ('presence','Presence',2500,5000),
    ('brilliance','Brilliance',5000,10000), ('air','Air',10000,20000),
]


def log(message):
    print(json.dumps(message), flush=True)


def decode(path):
    raw = subprocess.check_output(['ffmpeg','-v','error','-threads','1','-i',str(path),
        '-map','0:a:0','-ac','2','-ar',str(SR),'-f','f32le','pipe:1'])
    return np.frombuffer(raw, '<f4').reshape(-1,2).copy()


def stft_power(stereo, nfft, hop):
    """One-sided channel-averaged PSD; phase cancellation is not mixed in."""
    f,t,z=signal.stft(stereo[:,0],fs=SR,window='hann',nperseg=nfft,
                     noverlap=nfft-hop,nfft=nfft,boundary='zeros',padded=True,scaling='psd')
    p=(z.real*z.real+z.imag*z.imag).astype(np.float32)
    del z
    _,_,z=signal.stft(stereo[:,1],fs=SR,window='hann',nperseg=nfft,
                     noverlap=nfft-hop,nfft=nfft,boundary='zeros',padded=True,scaling='psd')
    p+=(z.real*z.real+z.imag*z.imag)
    p*=.5
    p[1:-1]*=2
    keep=t<len(stereo)/SR
    return f,t[keep],p[:,keep]


def db(x, floor=-120.):
    return np.maximum(10*np.log10(np.maximum(x,EPS)),floor)


def norm_rows(x):
    return x / np.maximum(np.linalg.norm(x,axis=1,keepdims=True),1e-12)


def cosine_difference(x, half_frames):
    """Cosine distance between means immediately before/after each frame."""
    x=np.asarray(x,dtype=np.float64)
    n=len(x);w=max(1,int(half_frames))
    cs=np.vstack([np.zeros((1,x.shape[1])),np.cumsum(x,axis=0)])
    i=np.arange(n);left=np.maximum(0,i-w);right=np.minimum(n,i+w)
    a=(cs[i]-cs[left])/np.maximum((i-left)[:,None],1)
    b=(cs[right]-cs[i])/np.maximum((right-i)[:,None],1)
    result=np.clip(1-np.sum(norm_rows(a)*norm_rows(b),axis=1),0,1)
    valid=(i>=w)&(i+w<n)&(np.linalg.norm(a,axis=1)>1e-10)&(np.linalg.norm(b,axis=1)>1e-10)
    return result,valid


def get_pitch_cache(base, audio_hash, cache_path=None):
    if cache_path is None:
        cache_path = ROOT / 'excerpt-pitch-cache.json'
        if not cache_path.exists():
            cache_path = base / 'music-layer-work/music-layers.json'
        if not cache_path.exists():
            return {}, None
    p = cache_path
    old=json.loads(p.read_text())
    if old['metadata']['audio_sha256']!=audio_hash:raise ValueError('Excerpt pitch cache belongs to another source')
    events=old['events']
    arrays={
        'excerpt_pitch_time':np.asarray([e['pitch_transition_time'] for e in events],np.float64),
        'excerpt_pitch_end':np.asarray([e['end'] for e in events],np.float64),
        'excerpt_pitch_midi':np.asarray([e['folded_pitch_midi'] for e in events],np.float32),
        'excerpt_pitch_confidence':np.asarray([e['pitch_class_confidence'] for e in events],np.float32),
        'excerpt_octave_confidence':np.asarray([e['octave_confidence'] for e in events],np.float32),
    }
    provenance={k:old['metadata'][k] for k in ['audio_sha256','source_start','source_end','pitch_method','confidence_meaning','folding_caution','cache_provenance']}
    provenance['included']='Only pitch-event observations. All old editorial grid, motif roles, A/B labels and movement controls are excluded.'
    return arrays,provenance


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--audio',type=Path,default=ROOT.parent/'upload/02 Aerodynamic.mp3')
    parser.add_argument('--out',type=Path,default=ROOT)
    parser.add_argument('--pitch-cache', type=Path, help='Optional legacy pitch estimates for this recording')
    args=parser.parse_args();args.out.mkdir(parents=True,exist_ok=True)
    began=clock.monotonic();audio_hash=hashlib.sha256(args.audio.read_bytes()).hexdigest()
    stereo=decode(args.audio);duration=len(stereo)/SR
    f,t,p=stft_power(stereo,NFFT,HOP)
    n=len(t);dt=HOP/SR;df=SR/NFFT
    anchors=np.minimum(np.rint(t*SR).astype(int),len(stereo)-1)
    valid_window=(t>=NFFT/(2*SR))&(t<duration-NFFT/(2*SR))
    channel_power=stereo*stereo
    smooth_power=ndimage.uniform_filter1d(channel_power,size=NFFT,axis=0,mode='constant')[anchors]
    levels=.5*(smooth_power[:,0]+smooth_power[:,1])
    rms=db(levels)
    quiet=rms<-65
    valid_audio=~quiet
    peak=ndimage.maximum_filter1d(np.max(np.abs(stereo),axis=1),size=NFFT,mode='constant')[anchors]
    peak_db=20*np.log10(np.maximum(peak,1e-6))
    scalars=[];values=[];valids=[]

    def add(key,label,unit,category,data,kind='descriptor',description='',limits='',visual='',bounds=None,mask=None):
        data=np.asarray(data,dtype=float)
        if data.shape!=(n,):raise ValueError((key,data.shape,n))
        mask=valid_audio.copy() if mask is None else np.asarray(mask,dtype=bool)
        mask=mask&np.isfinite(data)
        safe=np.nan_to_num(data,nan=0.,posinf=0.,neginf=0.)
        finite=safe[mask]
        if bounds is None:
            if len(finite):
                low,high=np.quantile(finite,[.02,.98]);pad=(high-low)*.08
                bounds=[float(low-pad),float(high+pad)] if high-low>1e-9 else [float(low-.5),float(high+.5)]
            else:bounds=[0.,1.]
        scalars.append({'key':key,'label':label,'unit':unit,'category':category,'kind':kind,
            'description':description,'limits':limits,'suggested_visual_use':visual,'display_range':bounds,
            'display_scale':'Fixed physical bounds' if unit in ['fraction','correlation'] else 'Whole-recording range; never fitted separately to this excerpt',
            'validity':'scalar_valid[:, index]; finite placeholders must be hidden wherever false.'})
        values.append(safe.astype(np.float32));valids.append(mask)

    add('rms_dbfs','Signal level (RMS)','dBFS','dynamics',rms,description='Square root of mean stereo-channel sample power in a centered92.9ms rectangular window, expressed in digital dBFS.',limits='Signal level, not calibrated listening volume or perceptual LUFS.',visual='Overall light level.',bounds=[-70,0],mask=valid_window)
    add('peak_dbfs','Sample peak','dBFS','dynamics',peak_db,description='Largest absolute sample across both channels in a centered92.9ms window.',limits='Sample peak; true inter-sample peaks are measured separately by FFmpeg.',bounds=[-70,3],mask=valid_window)
    add('crest_db','Peak above RMS','dB','dynamics',peak_db-rms,description='Sample-peak level minus stereo RMS level in the same window.',limits='A transient/dynamic-shape descriptor, not a compression detector.',visual='Pulse sharpness.',bounds=[0,30])
    smoothed_rms=ndimage.gaussian_filter1d(rms,1.5)
    slope=np.gradient(smoothed_rms,dt)
    add('level_slope_db_s','Level rise / fall','dB/s','dynamics',slope,description='Derivative of RMS dB after30ms Gaussian smoothing.',limits='Sensitive to gain changes and attacks; not tempo.',visual='Rate of gathering or dispersal.')
    level_range=ndimage.maximum_filter1d(rms,101)-ndimage.minimum_filter1d(rms,101)
    add('level_range_2s_db','Level range over2s','dB','dynamics',level_range,description='Maximum minus minimum92.9ms RMS dB inside a centered2.02s interval.',limits='Local level range, not standardized loudness range.',visual='Amount of contrast.',bounds=[0,40],mask=valid_audio&(t>1)&(t<duration-1))
    rms_lin=np.sqrt(levels);mean=ndimage.uniform_filter1d(rms_lin,51);mean2=ndimage.uniform_filter1d(rms_lin*rms_lin,51)
    modulation=np.sqrt(np.maximum(mean2-mean*mean,0))/np.maximum(mean,1e-12)
    add('envelope_modulation_1s','Envelope variation','coefficient','dynamics',modulation,description='RMS-envelope standard deviation divided by mean in a centered1.02s window.',limits='Includes notes and production effects; does not name a specific cause.',visual='Amount of fine motion.',bounds=[0,2],mask=valid_audio&(t>.51)&(t<duration-.51))
    clipping=ndimage.uniform_filter1d(np.any(np.abs(stereo)>=1.,axis=1).astype(float),size=SR)[anchors]
    add('clipped_sample_fraction','Samples reaching full scale','fraction','dynamics',clipping,description='Fraction of samples with either decoded channel magnitude at least1.0 in a centered1s window.',limits='A decoded-sample condition, not proof of audible distortion.',bounds=[0,1],mask=valid_window)
    log({'stage':'dynamics','seconds':round(clock.monotonic()-began,1),'duration':duration,'frames':n})

    band_power=np.stack([p[(f>=lo)&(f<hi)].sum(axis=0)*df for _,_,lo,hi in BANDS],axis=1)
    band_total=np.maximum(band_power.sum(axis=1,keepdims=True),EPS)
    bands_db=db(band_power).astype(np.float32);bands_share=(band_power/band_total).astype(np.float32)
    for j,(key,label,lo,hi) in enumerate(BANDS):
        add('band_'+key+'_db',label+' level','dBFS','bands',bands_db[:,j],description=f'Integrated channel-averaged, one-sided Hann-window spectral power from{lo} to{hi}Hz.',limits='FFT bin boundaries approximate the stated frequencies. Bands are not instruments.',visual='Independent layer brightness.',bounds=[-90,0])
        add('band_'+key+'_share',label+' energy share','fraction','bands',bands_share[:,j],description=f'{lo}–{hi}Hz band power divided by total20Hz–20kHz band power.',limits='Relative shares sum to1; one band can gain share because another became quieter.',visual='Relative activation of a surface region.',bounds=[0,1])

    freq_keep=(f>=20)&(f<=20000);freq=f[freq_keep];ps=p[freq_keep];mag=np.sqrt(ps)
    mag_total=np.maximum(mag.sum(axis=0),EPS);prob=mag/mag_total
    centroid=(prob*freq[:,None]).sum(axis=0)
    diff=freq[:,None]-centroid
    variance=(prob*diff**2).sum(axis=0);bandwidth=np.sqrt(np.maximum(variance,EPS))
    skew=(prob*diff**3).sum(axis=0)/np.maximum(bandwidth**3,EPS)
    kurt=(prob*diff**4).sum(axis=0)/np.maximum(bandwidth**4,EPS)
    power_total=np.maximum(ps.sum(axis=0),EPS);q=ps/power_total
    cumulative=np.cumsum(q,axis=0)
    flatness=np.exp(np.mean(np.log(np.maximum(ps,EPS)),axis=0))/np.maximum(ps.mean(axis=0),EPS)
    entropy=-np.sum(q*np.log(np.maximum(q,EPS)),axis=0)/math.log(len(freq))
    peak_index=np.argmax(ps,axis=0);dominant=freq[peak_index]
    add('centroid_hz','Spectral brightness','Hz','spectrum',centroid,description='Magnitude-weighted mean frequency of the20Hz–20kHz stereo-average spectrum.',limits='Spectral brightness, not the fundamental pitch.',visual='Light tone or sharpness.',bounds=[20,12000])
    add('bandwidth_hz','Spectral spread','Hz','spectrum',bandwidth,description='Magnitude-weighted standard deviation of frequency around the centroid.',visual='Width of an active region.',bounds=[0,10000])
    for pct in [85,95]:
        roll=freq[np.argmax(cumulative>=pct/100,axis=0)]
        add('rolloff'+str(pct)+'_hz',f'{pct}% energy frequency','Hz','spectrum',roll,description=f'Frequency below which{pct}% of20Hz–20kHz spectral power lies.',limits='Describes energy distribution; not a highest played note.',bounds=[20,20000])
    add('flatness','Spectral flatness','fraction','spectrum',flatness,description='Geometric mean divided by arithmetic mean of spectral power over20Hz–20kHz.',limits='Noise-like versus concentrated spectrum; not a direct distortion or instrument label.',visual='Continuous lines versus diffuse particles.',bounds=[0,1])
    add('spectral_entropy','Spectral entropy','fraction','spectrum',entropy,description='Normalized Shannon entropy of power across linear frequency bins.',limits='Uniform spectral power approaches1. Correlated with other spread descriptors.',visual='Texture dispersion.',bounds=[0,1])
    signs=np.signbit(stereo.mean(axis=1));zc=np.r_[0,signs[1:]!=signs[:-1]].astype(float)
    zcr=ndimage.uniform_filter1d(zc,size=NFFT,mode='constant')[anchors]*SR
    add('zero_crossing_rate','Zero-crossing rate','crossings/s','spectrum',zcr,description='Sign transitions per second in a92.9ms mono-average sample window.',limits='A coarse waveform descriptor; sensitive to noise and waveform shape, not a note estimate.',bounds=[0,22050])
    add('dominant_frequency_hz','Strongest spectral peak','Hz','spectrum',dominant,description='Frequency bin with the greatest channel-averaged power between20Hz and20kHz.',limits='Can select bass, a harmonic or a percussion peak. It is not melody/F0.',visual='Optional diagnostic marker only.',bounds=[20,8000])
    add('spectral_skewness','Spectral skewness','moment','spectrum',skew,description='Third standardized moment of the magnitude frequency distribution.',limits='Spectral-shape statistic with no automatic semantic meaning.')
    add('spectral_kurtosis','Spectral kurtosis','moment','spectrum',kurt,description='Fourth standardized moment of the magnitude frequency distribution.',limits='Tail/peakedness statistic; often correlated with spectral spread.')
    add('spectral_peak_share','Strongest-bin power share','fraction','spectrum',ps.max(axis=0)/power_total,description='Greatest spectral-bin power divided by total20Hz–20kHz power.',limits='FFT-resolution-dependent concentration, not pitch confidence.',bounds=[0,1])
    del diff,prob,cumulative,mag

    # Fixed logarithmic frequency grid, preserving absolute power density.
    edges=np.geomspace(20,20000,129);spec=np.zeros((n,128),np.float32)
    for j in range(128):
        which=(f>=edges[j])&(f<edges[j+1])
        if which.any():spec[:,j]=p[which].mean(axis=0)
        else:
            k=np.argmin(abs(f-math.sqrt(edges[j]*edges[j+1])));spec[:,j]=p[k]
    spectrum_db=db(spec,floor=-110)
    spectrum_hz=np.sqrt(edges[:-1]*edges[1:])

    # MFCCs summarize a fixed mel-filter spectral envelope; no semantic labels.
    hz_to_mel=lambda x:2595*np.log10(1+np.asarray(x)/700)
    mel_to_hz=lambda x:700*(10**(np.asarray(x)/2595)-1)
    mel_edges=mel_to_hz(np.linspace(hz_to_mel(20),hz_to_mel(20000),42))
    filters=np.zeros((40,len(f)),np.float32)
    for j in range(40):
        a,b,c=mel_edges[j:j+3]
        filters[j]=np.maximum(0,np.minimum((f-a)/(b-a),(c-f)/(c-b)))
    mel_energy=(filters@p)*df
    mfcc=dct(db(mel_energy),type=2,axis=0,norm='ortho')[:13].T.astype(np.float32)

    # Median-filter masks separate sustained spectral ridges from broad attacks.
    # They do not create isolated instruments or reconstruct separated audio.
    magnitude=np.sqrt(p)
    harmonic_med=ndimage.median_filter(magnitude,size=(1,17),mode='reflect')
    percussion_med=ndimage.median_filter(magnitude,size=(17,1),mode='reflect')
    hm=harmonic_med**2/(harmonic_med**2+percussion_med**2+EPS)
    full_power=np.maximum(p.sum(axis=0),EPS)
    harmonic_fraction=(p*hm).sum(axis=0)/full_power
    add('harmonic_fraction','Sustained-spectrum share','fraction','texture',harmonic_fraction,kind='proxy',description='Power assigned to a time-median harmonic mask:17frames(340ms) versus17frequency bins(~183Hz).',limits='HPSS-style soft mask on the mixed recording; not an instrument stem or harmonic certainty.',visual='Sustained strands.',bounds=[0,1],mask=valid_audio&(t>.17)&(t<duration-.17))
    add('percussive_fraction','Attack-spectrum share','fraction','texture',1-harmonic_fraction,kind='proxy',description='Complement of the sustained-spectrum soft-mask power share.',limits='Includes any broadband transient, not just drums. Complementary, not independent.',visual='Particle accents.',bounds=[0,1],mask=valid_audio&(t>.17)&(t<duration-.17))
    del magnitude,harmonic_med,percussion_med,hm
    log({'stage':'spectrum_and_texture','seconds':round(clock.monotonic()-began,1)})

    # Fresh attacks from a short-window stereo spectrum; no inherited grid/cues.
    ff,ft,fp=stft_power(stereo,FAST_NFFT,FAST_HOP)
    compression=np.log1p(np.sqrt(fp)*1000)
    delta=np.maximum(np.diff(compression,axis=1,prepend=compression[:,:1]),0)
    focus=(ff>=80)&(ff<=16000)
    flux=delta[focus].mean(axis=0)
    flux=ndimage.gaussian_filter1d(flux,.65)
    fdt=FAST_HOP/SR
    for key,label,lo,hi in [('onset_flux','New spectral activity',80,16000),('bass_flux','Low-band attacks',20,250),('mid_flux','Mid-band attacks',250,2500),('high_flux','High-band attacks',2500,20000)]:
        data=ndimage.gaussian_filter1d(delta[(ff>=lo)&(ff<hi)].mean(axis=0),.65)
        add(key,label,'log-change','rhythm',np.interp(t,ft,data),description=f'Mean positive change of log-compressed spectral amplitude in{lo}–{hi}Hz,23.2ms centered windows at100Hz.',limits='Novel spectral activity; a transient may contain several notes or no pitched note.',visual='Attack intensity.',bounds=None)
    median=ndimage.median_filter(flux,size=51)
    spread=ndimage.median_filter(np.abs(flux-median),size=51)
    threshold=median+1.0*spread+.01*np.quantile(flux,.95)
    peaks,properties=signal.find_peaks(flux,distance=6,prominence=max(.001,.045*np.quantile(flux,.95)))
    peaks=peaks[(flux[peaks]>threshold[peaks])&(np.interp(ft[peaks],t,rms)>-60)&(ft[peaks]>.035)&(ft[peaks]<duration-.035)]
    onset_times=ft[peaks];onset_strength=flux[peaks]
    def count(window):
        return (np.searchsorted(onset_times,t+window/2,side='right')-np.searchsorted(onset_times,t-window/2,side='left'))/window
    for window in [1,4]:
        add(f'attack_rate_{window}s',f'Attacks per second ({window}s)','attacks/s','rhythm',count(window),kind='estimate',description=f'Detected transient candidates counted in a centered{window}s interval and divided by its duration.',limits='Detector-specific activity, not a verified count of notes.',visual='Particle activation or local detail.',bounds=[0,16],mask=valid_audio&(t>=window/2)&(t<duration-window/2))
    io=np.diff(onset_times);io_times=onset_times[1:]
    ioi=np.interp(t,io_times,io) if len(io) else np.zeros(n)
    interval_valid = valid_audio & (t >= io_times[0]) & (t <= io_times[-1]) if len(io) else np.zeros(n, dtype=bool)
    add('io_interval_s','Attack spacing','s','rhythm',ioi,kind='estimate',description='Interval between consecutive detected attacks, interpolated from the later attack timestamp.',limits='Offline descriptor. Can reflect detector omissions; not the beat period.',visual='Spacing of repeated accents.',bounds=[0,1],mask=interval_valid)
    regularity=np.zeros(n)
    for i,x in enumerate(t):
        local=io[(io_times>=x-2)&(io_times<x+2)]
        if len(local)>=3:regularity[i]=1/(1+np.std(local)/max(np.mean(local),1e-9))
    add('io_regularity','Attack-spacing regularity','fraction','rhythm',regularity,kind='proxy',description='1/(1+coefficient of variation of detected inter-attack intervals) in a centered4s window.',limits='High for regular detected spacing; not a groove, swing, or musical-quality rating.',bounds=[0,1],mask=valid_audio&(t>2)&(t<duration-2)&(regularity>0))

    # Periodicity map uses actual onset-envelope autocorrelation in8s windows.
    bpm_axis=np.arange(40.,301.,1.);rhythm_time=np.arange(0,duration,.2)
    rhythm_map=np.zeros((len(rhythm_time),len(bpm_axis)),np.float32)
    tempo=np.zeros(len(rhythm_time));tempo_strength=np.zeros(len(rhythm_time));tempo_margin=np.zeros(len(rhythm_time))
    radius=400;window=np.hanning(radius*2+1)
    padded=np.pad(flux,(radius,radius),mode='constant')
    lags=np.arange(radius*2+1)*fdt
    for i,rt in enumerate(rhythm_time):
        center=int(round(rt/fdt));segment=padded[center:center+2*radius+1]
        if len(segment)!=len(window):continue
        segment=(segment-np.mean(segment))*window
        ac=irfft(abs(rfft(segment,n=2048))**2,n=2048)[:len(segment)]
        if ac[0]<1e-12:continue
        ac/=ac[0]
        row=np.clip(np.interp(60/bpm_axis,lags,ac),0,1)
        rhythm_map[i]=row
        candidates,_=signal.find_peaks(row,distance=8)
        candidates=[k for k in candidates if 60<=bpm_axis[k]<=180]
        if candidates:
            rank=sorted(candidates,key=lambda k:row[k],reverse=True);k=rank[0]
            tempo[i]=bpm_axis[k];tempo_strength[i]=row[k]
            tempo_margin[i]=row[k]-(row[rank[1]] if len(rank)>1 else 0)
    tempo_valid=(rhythm_time>=4)&(rhythm_time<duration-4)&(tempo_strength>.08)
    for key,label,data,unit,bounds in [('tempo_candidate_bpm','Strongest tempo candidate',tempo,'BPM',[60,180]),('tempo_peak_strength','Rhythm periodicity strength',tempo_strength,'correlation',[0,1]),('tempo_candidate_margin','Tempo-candidate separation',tempo_margin,'correlation',[0,1])]:
        add(key,label,unit,'rhythm',np.interp(t,rhythm_time,data),kind='estimate',description='Strongest onset-autocorrelation peak among60–180BPM candidates in an8s centered window; the full map spans40–300BPM.',limits='Half/double tempo ambiguity and changing texture can move this peak without a real tempo change. Strength/margin are not calibrated confidence.',visual='Diagnostic only until beat interpretation is reviewed.',bounds=bounds,mask=valid_audio&(np.interp(t,rhythm_time,tempo_valid.astype(float))>.999))
    global_centered=flux-flux.mean();ac=signal.correlate(global_centered,global_centered,mode='full',method='fft')[len(flux)-1:]
    ac/=max(ac[0],EPS);global_map=np.clip(np.interp(60/bpm_axis,np.arange(len(ac))*fdt,ac),0,1)
    candidates,_=signal.find_peaks(global_map,distance=6)
    candidates=sorted(candidates,key=lambda k:global_map[k],reverse=True)[:8]
    global_candidates=[{'bpm':float(bpm_axis[k]),'strength':float(global_map[k])} for k in candidates]
    del fp,compression,delta
    log({'stage':'rhythm','seconds':round(clock.monotonic()-began,1),'attacks':len(onset_times),'tempo_candidates':global_candidates[:4]})

    # Stereo time-domain descriptors preserve channel identity; no visual pan.
    left=smooth_power[:,0];right=smooth_power[:,1]
    cross=ndimage.uniform_filter1d(stereo[:,0]*stereo[:,1],size=NFFT,mode='constant')[anchors]
    total=np.maximum(left+right,EPS)
    balance=(right-left)/total;coherence=np.clip(cross/np.sqrt(np.maximum(left*right,EPS)),-1,1)
    mid=np.maximum((left+right+2*cross)/4,0);side=np.maximum((left+right-2*cross)/4,0)
    add('stereo_balance','Left / right energy balance','balance','stereo',balance,description='(Right power − left power)/(right power + left power) in a centered92.9ms sample window.',limits='Whole-mix channel balance, not individual instrument position.',visual='Measured lateral bias.',bounds=[-1,1])
    add('stereo_correlation','Left / right correlation','correlation','stereo',coherence,description='Mean left×right divided by the square root of the two mean channel powers.',limits='Phase/coherence descriptor; does not uniquely determine perceived width.',visual='Coherent versus dispersed texture.',bounds=[-1,1])
    add('side_energy_fraction','Stereo side-energy share','fraction','stereo',side/np.maximum(mid+side,EPS),description='Power of(L−R)/2 divided by the combined powers of(L+R)/2 and(L−R)/2.',limits='A mid/side width proxy, affected by phase and channel imbalance.',visual='Width of halo or surface activation.',bounds=[0,1])
    for key,label,data in [('left_dbfs','Left channel RMS',left),('right_dbfs','Right channel RMS',right),('mid_dbfs','Mid component RMS',mid),('side_dbfs','Side component RMS',side)]:
        add(key,label,'dBFS','stereo',db(data),description='Centered92.9ms sample-domain mean power expressed in digital dBFS.',limits='A level of the mixed recording, not a separated source.',bounds=[-90,0])
    add('stereo_level_difference_db','Right minus left level','dB','stereo',db(right)-db(left),description='Right-channel RMS dBFS minus left-channel RMS dBFS.',limits='Same balance information in dB; not an independent musical dimension.',bounds=[-18,18])

    # Spectral pitch-class energy, including harmonics; not transcription.
    pitch_f=(f>=65.406)&(f<=5000)
    midi=69+12*np.log2(f[pitch_f]/440)
    nearest=np.rint(midi).astype(int);tuning_distance=np.abs(midi-nearest)
    weights=np.maximum(0,1-tuning_distance/.5)
    chroma_power=np.zeros((n,12),np.float32)
    for pc in range(12):
        mask=nearest%12==pc
        chroma_power[:,pc]=(p[pitch_f][mask]*weights[mask,None]).sum(axis=0)*df
    chroma=chroma_power/np.maximum(chroma_power.sum(axis=1,keepdims=True),EPS)
    chroma[~valid_audio]=0
    chroma_entropy=-np.sum(chroma*np.log(np.maximum(chroma,EPS)),axis=1)/math.log(12)
    concentration=chroma.max(axis=1)
    change=np.r_[0,np.sqrt(np.sum(np.diff(chroma,axis=0)**2,axis=1))]
    add('chroma_concentration','Pitch-class concentration','fraction','harmony',concentration,kind='proxy',description='Largest of12 normalized spectral pitch-class energies from65Hz–5kHz.',limits='Harmonics contribute. High concentration is not certainty about the played note.',visual='Single versus distributed activation.',bounds=[0,1])
    add('chroma_entropy','Pitch-class spread','fraction','harmony',chroma_entropy,kind='proxy',description='Normalized entropy of the12 spectral pitch-class shares.',limits='A mixed-spectrum distribution, not chord complexity or emotional tension.',visual='Number of active color/shape components.',bounds=[0,1])
    add('chroma_change','Pitch-class change','distance/frame','harmony',change,kind='proxy',description='Euclidean distance between consecutive normalized chroma frames20ms apart.',limits='Can change with timbre/harmonics as well as harmony.',visual='Small changes in local form.',bounds=[0,math.sqrt(2)])
    profiles=np.array([[6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88],[6.33,2.68,3.52,5.38,2.60,3.53,2.54,4.75,3.98,2.69,3.34,3.17]])
    templates=np.stack([np.roll(profile,root) for profile in profiles for root in range(12)])
    templates=norm_rows(templates-templates.mean(axis=1,keepdims=True))
    local_chroma=ndimage.uniform_filter1d(chroma_power,size=801,axis=0)
    local_norm=norm_rows(local_chroma-local_chroma.mean(axis=1,keepdims=True))
    key_scores=local_norm@templates.T
    order=np.argsort(key_scores,axis=1)
    key_index=order[:,-1];key_best=np.take_along_axis(key_scores,order[:,-1:],axis=1)[:,0]
    key_second=np.take_along_axis(key_scores,order[:,-2:-1],axis=1)[:,0]
    key_mask=valid_audio&(t>=8)&(t<duration-8)
    add('key_template_score','Tonal-template match','correlation','harmony',key_best,kind='estimate',description='Best Pearson correlation between16s mean spectral chroma and24 rotated Krumhansl-Kessler major/minor profiles.',limits='Rough tonal-center hypothesis from mixed spectral energy, not a verified key or mood classifier. Profile score is not probability.',bounds=[-1,1],mask=key_mask)
    add('key_template_margin','Tonal-template separation','correlation','harmony',key_best-key_second,kind='estimate',description='Best minus second-best of the24 tonal-profile correlation scores.',limits='Often small because related keys share notes; not calibrated confidence.',bounds=[0,1],mask=key_mask)

    # Compare neighborhoods on multiple timescales without prescribed sections.
    log_spectral=np.log1p(spec*1e6)
    for seconds in [.25,1,4]:
        distance,mask=cosine_difference(log_spectral,round(seconds/dt))
        label='250ms' if seconds==.25 else str(int(seconds))+'s'
        add('spectral_change_'+label,'Spectral change '+label,'distance','structure',distance,kind='proxy',description=f'Cosine distance between mean log spectra in the{seconds}s immediately before and after each timestamp.',limits='Marks candidate changes; not automatically a verse, chorus, drop or phrase.',visual='Candidate surface/material transition.',bounds=[0,1],mask=valid_audio&mask)
    for seconds in [1,4]:
        distance,mask=cosine_difference(chroma_power,round(seconds/dt))
        add('harmonic_change_'+str(seconds)+'s','Pitch-class change '+str(seconds)+'s','distance','structure',distance,kind='proxy',description=f'Cosine distance between mean spectral chroma in the{seconds}s before and after each timestamp.',limits='Candidate harmonic/timbral change. It does not establish a cadence or chord label.',visual='Candidate palette-family change.',bounds=[0,1],mask=valid_audio&mask)
    structure_time=np.arange(0,duration,.25)
    structure_chroma=np.stack([np.interp(structure_time,t,ndimage.uniform_filter1d(chroma_power[:,j],size=25)) for j in range(12)],axis=1)
    structure_logspec=np.stack([np.interp(structure_time,t,ndimage.uniform_filter1d(log_spectral[:,j],size=25)) for j in range(128)],axis=1)
    structural=np.concatenate([norm_rows(structure_chroma)/math.sqrt(2),norm_rows(structure_logspec)/math.sqrt(2)],axis=1)
    structure_valid=np.interp(structure_time,t,valid_audio.astype(float))>.999
    similarity=np.clip(structural@structural.T,0,1).astype(np.float32)
    similarity[~structure_valid,:]=0;similarity[:,~structure_valid]=0
    recurrence=np.zeros(len(structure_time));recurrence_lag=np.zeros(len(structure_time));recurrence_valid=np.zeros(len(structure_time),bool)
    for i in range(len(structure_time)):
        a=max(0,i-64);b=max(0,i-8)
        candidates=np.flatnonzero(structure_valid[a:b])+a
        if len(candidates) and structure_valid[i]:
            j=int(candidates[np.argmax(similarity[i,candidates])]);recurrence[i]=similarity[i,j];recurrence_lag[i]=structure_time[i]-structure_time[j];recurrence_valid[i]=True
    recurrence_mask=valid_audio&(np.interp(t,structure_time,recurrence_valid.astype(float))>.999)
    add('recurrence_2_16s','Similarity to recent past','similarity','structure',np.interp(t,structure_time,recurrence),kind='proxy',description='Best cosine similarity to a0.5s-smoothed spectrum+chroma observation2–16s earlier.',limits='Similar texture or sustained chords can score highly without the same melodic motif. Not a semantic repetition label.',visual='Candidate recurring visual identity.',bounds=[0,1],mask=recurrence_mask)
    add('recurrence_lag_s','Best recent-match lag','s','structure',np.interp(t,structure_time,recurrence_lag),kind='estimate',description='Time separation of the best2–16s recent-past feature match.',limits='A texture/harmony resemblance lag; not a verified phrase length or beat period.',bounds=[2,16],mask=recurrence_mask)

    # Independent perceptually weighted loudness may be supplied by the parent.
    loudness_path=args.out/'loudness.json'
    loudness_merged=False
    if loudness_path.exists():
        raw=json.loads(loudness_path.read_text())
        if raw.get('audio_sha256',raw.get('source_sha256')) not in (None,audio_hash):raise ValueError('Loudness source mismatch')
        rows=raw.get('frames',raw.get('measurements',[]))
        if rows:
            ltimes=np.array([r.get('time',r.get('t',0)) for r in rows])
            for field,key,label,unit,support,valid_key in [('M','lufs_momentary','Momentary loudness','LUFS',.4,'momentary_valid'),('S','lufs_shortterm','Short-term loudness','LUFS',3.,'shortterm_valid')]:
                if field in rows[0]:
                    lv=np.array([r[field] if r[field] is not None else -120. for r in rows],float)
                    vm=np.array([bool(r.get(valid_key,True)) and r[field] is not None for r in rows],float)
                    add(key,label,unit,'dynamics',np.interp(t,ltimes,lv),kind='standard_measure',description=f'FFmpeg EBU-R128 K-weighted loudness,{support}s trailing window, timestamped at its end; native sample interval100ms.',limits='Digital perceptually weighted level, not the listener playback volume. Offline interpolation retains the parent trace timing.',bounds=[-60,0],mask=(t>=support)&(t<=ltimes[-1])&(np.interp(t,ltimes,vm)>.999))
                    loudness_merged=True

    pitch_arrays,pitch_provenance=get_pitch_cache(ROOT.parent,audio_hash,args.pitch_cache)
    waveform_stride=441
    padded=np.pad(stereo,((0,(-len(stereo))%waveform_stride),(0,0)))
    waveblocks=padded.reshape(-1,waveform_stride,2)
    waveform_min=waveblocks.min(axis=(1,2)).astype(np.float32)
    waveform_max=waveblocks.max(axis=(1,2)).astype(np.float32)
    waveform_time=np.arange(len(waveblocks))*waveform_stride/SR
    all_values=np.stack(values,axis=1).astype(np.float32)
    all_valid=np.stack(valids,axis=1)
    keys=[c['key'] for c in scalars]
    arrays=dict(time=t.astype(np.float64),scalar_values=all_values,scalar_keys=np.array(keys),scalar_valid=all_valid,
        valid_audio=valid_audio,valid_window=valid_window,bands_db=bands_db,bands_share=bands_share,chroma=chroma.astype(np.float32),
        spectrum_db=spectrum_db[::2].astype(np.float32),spectrum_time=t[::2],spectrum_hz=spectrum_hz,
        rhythm_map=rhythm_map,rhythm_time=rhythm_time,rhythm_bpm=bpm_axis,rhythm_valid=tempo_valid,
        structure_similarity=similarity,structure_time=structure_time,structure_valid=structure_valid,structure_recurrence_valid=recurrence_valid,
        onsets_time=onset_times,onsets_strength=onset_strength.astype(np.float32),
        onset_time=ft,onset_flux=flux.astype(np.float32),onset_threshold=threshold.astype(np.float32),
        mfcc=mfcc,mfcc_time=t,key_candidate_index=key_index.astype(np.int8),key_scores=key_scores.astype(np.float32),
        waveform_time=waveform_time,waveform_min=waveform_min,waveform_max=waveform_max,**pitch_arrays)
    np.savez_compressed(args.out/'features.npz',**arrays)
    metadata={'source_filename':args.audio.name,'source_sha256':audio_hash,'duration':duration,'decoded_samples':len(stereo),'sr':SR,'hop':HOP,
        'scalar_sample_rate':1/dt,'frames':n,'excerpt_start':62.7744,'excerpt_end':78.399648,
        'windows':{'main_spectrum':'4096samples92.8798ms centered Hann, hop882samples20ms','sample_levels_stereo':'4096samples92.8798ms centered rectangle','onset':'1024samples23.21995ms centered Hann, hop441samples10ms','rhythm':'8s centered Hann autocorrelation, sampled each0.2s','tonal_templates':'16s centered mean chroma','structure':'0.5s centered smoothed features at4Hz'},
        'time_origin':'Time0 is first gapless decoded PCM sample; container delay is not re-added. All main frame times are FFT-window centers.',
        'quiet_threshold_dbfs':-65,'offline':True,'uses_authored_beat_grid':False,'uses_authored_A_B':False,
        'stereo_power_policy':'Spectral power is mean of independent channel powers. Sample/stereo statistics retain actual channel identity. Zero crossings alone use mono average.',
        'loudness_merged':loudness_merged,'standard_loudness_summary':raw.get('summary') if loudness_path.exists() else None,
        'limits':['Windowed measurements use surrounding audio and are not causal live-control estimates.','Multiple descriptors are correlated; feature count is not count of independent musical meanings.','No instrument separation, complete note transcription, semantic emotion, or verified whole-song section labels.']}
    catalog={'schema_version':1,'metadata':metadata,'scalars':scalars,
        'bands':[{'key':key,'label':label,'low_hz':lo,'high_hz':hi} for key,label,lo,hi in BANDS],
        'vectors':{'bands_db':{'unit':'dBFS','description':'Absolute integrated spectral band power; one-sided PSD timesfrequency bin width.'},
            'bands_share':{'unit':'fraction','description':'Rows sum1 across20Hz–20kHz when audible.'},
            'chroma':{'labels':NOTES,'unit':'fraction','description':'Rows sum1 across12 spectral pitch classes, including harmonics; no octave or instrument identity.'},
            'spectrum_db':{'unit':'dBFS/Hz','description':'Mean one-sided stereo PSD in128 logarithmic bins20Hz–20kHz; no per-frame normalization. Floor−110dBFS/Hz.'},
            'mfcc':{'labels':['MFCC'+str(i) for i in range(13)],'unit':'DCT(log-mel power)','description':'First13orthonormal DCT-II coefficients of40mel-band energies in dB. Nonsemantic spectral-envelope coordinates; coefficient0 includes overall level.'},
            'rhythm_map':{'unit':'normalized autocorrelation','description':'8s onset-envelope periodicity evaluated40–300BPM. Multiple harmonically related peaks are expected.'},
            'structure_similarity':{'unit':'cosine similarity','description':'Equal-weight normalized chroma plus log-spectrum snapshots, smoothed0.5s, at4Hz. Similarity is not proof of identical musical phrases.'}},
        'key_candidate_labels':[note+' major' for note in NOTES]+[note+' minor' for note in NOTES],
        'key_profiles_source':'https://music21.org/music21docs/_modules/music21/analysis/discrete.html',
        'excerpt_pitch_cache':pitch_provenance,
        'not_measured':['Verified instrument stems or individual performers','Complete/polyphonic note transcription and true played octaves','A definitive emotional color palette','Lyrical meaning or narrative','True loudspeaker level or listener loudness','Automatically verified verse/chorus/drop or call-and-response labels','An imposed left/right musical battle']}
    (args.out/'feature-catalog.json').write_text(json.dumps(catalog,indent=2,allow_nan=False)+'\n')
    excerpt=(t>=metadata['excerpt_start'])&(t<metadata['excerpt_end'])
    summaries=[]
    for j,c in enumerate(scalars):
        whole=all_values[all_valid[:,j],j];clip=all_values[excerpt&all_valid[:,j],j]
        def describe(a):
            if not len(a):return {'valid_samples':0}
            return {'valid_samples':len(a),'min':float(np.min(a)),'p05':float(np.quantile(a,.05)),'median':float(np.median(a)),'p95':float(np.quantile(a,.95)),'max':float(np.max(a)),'std':float(np.std(a))}
        ws=describe(whole);cs=describe(clip)
        ratio=0.
        if len(whole) and len(clip):ratio=(cs['p95']-cs['p05'])/max(ws['p95']-ws['p05'],1e-9)
        summaries.append({'key':c['key'],'whole':ws,'excerpt':cs,'excerpt_span_vs_whole':float(ratio),
                          'interpretation':'Little excerpt variation' if ratio<.1 else 'Varies within excerpt'})
    summary={'schema_version':1,'metadata':metadata,'scalar_count':len(scalars),'matrix_dimensions':{k:list(v.shape) for k,v in arrays.items()},
        'global_tempo_candidates':global_candidates,'onset_count':len(onset_times),
        'excerpt_onset_count':int(np.sum((onset_times>=metadata['excerpt_start'])&(onset_times<metadata['excerpt_end']))),
        'measurements':summaries,'analysis_seconds':round(clock.monotonic()-began,2)}
    (args.out/'analysis-summary.json').write_text(json.dumps(summary,indent=2,allow_nan=False)+'\n')
    log({'finished':str(args.out/'features.npz'),'scalars':len(scalars),'frames':n,'duration':duration,'seconds':summary['analysis_seconds'],'bytes':(args.out/'features.npz').stat().st_size})


if __name__=='__main__':main()
