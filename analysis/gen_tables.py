"""LaTeX for the arXiv tables (fairness + energy at B=32; Fed-ISIC2019 batch sweep), from corr.json."""
import json, sys, statistics as st
from collections import defaultdict
d=json.load(open(sys.argv[1] if len(sys.argv)>1 else 'corr.json'))
by=defaultdict(dict)
for r in d['runs']: by[r['configId']][r['seed']]=r
MODS=[('deit_tiny','DeiT-Tiny'),('mobilevit_xs','MobileViT-XS'),('mobilenetv2','MobileNetV2'),('efficientnet_b0','EfficientNet-B0')]
ALGS=[('fedavg','FedAvg'),('fedprox','FedProx'),('fedyogi','FedYogi'),('qfedavg','q-FedAvg'),('oort_yogi','Oort+Yogi')]
E_=lambda r:(r['target']['energyJ']/1e3 if r['target'] and r['target'].get('round') else None)
def cell(k,f,fmt):
    R=list(by.get(k,{}).values())
    if not R: return '--'
    v=[f(r) for r in R]
    if any(x is None for x in v): return 'n.r.'
    s=fmt.format(st.mean(v)); return s+('$^\\dagger$' if len(R)<3 else '')
out=[]
# Table IV
hdr=' & '.join(r'\multicolumn{2}{c}{\textbf{'+n+'}}' for _,n in MODS)
cm=' '.join(r'\cmidrule(lr){%d-%d}'%(2+2*i,3+2*i) for i in range(4))
out.append(r'''\begin{table*}[t]
\caption{\add{Worst-client accuracy and energy to target at $B=32$ (mean of three seeds). Worst is the worst-decile accuracy $A_{w10}$ on FEMNIST and the worst-hospital balanced accuracy on Fed-ISIC2019, and E is the energy to target. n.r.\ = target not reached.}}
\label{tab:fair_energy}
\centering
\footnotesize
\setlength{\tabcolsep}{5pt}
\begin{tabular*}{\textwidth}{@{\extracolsep{\fill}}l*{4}{cc}@{}}
\toprule
 & '''+hdr+r''' \\
'''+cm+r'''
\textbf{Algorithm} & Worst (\%) & E (kJ) & Worst (\%) & E (kJ) & Worst (\%) & E (kJ) & Worst (\%) & E (kJ) \\
\midrule''')
for ds,title,algs in (('femnist','FEMNIST',ALGS),('isic','Fed-ISIC2019',ALGS[:4])):
    out.append(r'\multicolumn{9}{@{}l}{\textit{'+title+r'}}\\')
    for a,an in algs:
        row=[an]
        for m,_ in MODS:
            k=f'{ds}|{m}|{a}|32'; row+= [cell(k,lambda r:r['worstClient'],'{:.1f}'), cell(k,E_,'{:.0f}')]
        out.append(' & '.join(row)+r' \\')
    if ds=='femnist': out.append(r'\midrule')
out.append(r'''\bottomrule
\end{tabular*}
\end{table*}''')
# Table V
out.append(r'''
\begin{table*}[t]
\caption{\add{Fed-ISIC2019 batch-size sweep for all four models: balanced accuracy (Bacc, \%), worst-hospital balanced accuracy (Worst, \%) and energy to the 55\% target (E, kJ), mean of three seeds. Bold marks the most accurate configuration. n.r.\ = target not reached.}}
\label{tab:isic_batch}
\centering
\scriptsize
\setlength{\tabcolsep}{3.2pt}
\begin{tabular}{@{}ll*{4}{ccc}@{}}
\toprule
& & \multicolumn{3}{c}{\textbf{FedAvg}} & \multicolumn{3}{c}{\textbf{FedProx}} & \multicolumn{3}{c}{\textbf{FedYogi}} & \multicolumn{3}{c}{\textbf{q-FedAvg}} \\
\cmidrule(lr){3-5}\cmidrule(lr){6-8}\cmidrule(lr){9-11}\cmidrule(lr){12-14}
\textbf{Model} & $B$ & Bacc & Worst & E & Bacc & Worst & E & Bacc & Worst & E & Bacc & Worst & E \\
\midrule''')
best=max(((st.mean(r['finalAccuracy'] for r in v.values()),k) for k,v in by.items() if k.startswith('isic') and len(v)==3))[1]
for mi,(m,mn) in enumerate(MODS):
    for bi,b in enumerate((16,32,64)):
        row=[mn if bi==0 else '',str(b)]
        for a,_ in ALGS[:4]:
            k=f'isic|{m}|{a}|{b}'; acc=cell(k,lambda r:r['finalAccuracy'],'{:.1f}')
            row+=[('\\textbf{'+acc+'}' if k==best else acc), cell(k,lambda r:r['worstClient'],'{:.1f}'), cell(k,E_,'{:.0f}')]
        out.append(' & '.join(row)+r' \\')
    if mi<3: out.append(r'\midrule')
out.append(r'''\bottomrule
\end{tabular}
\end{table*}''')
open('tables_arxiv.tex','w').write('\n'.join(out)+'\n'); print('\n'.join(out))
