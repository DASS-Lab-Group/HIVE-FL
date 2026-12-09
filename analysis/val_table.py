"""Builds the held-out validation table (tab:validation) from heldout_validation.py and extras.py output."""
import re, subprocess, sys
src = sys.argv[1] if len(sys.argv) > 1 else 'corr.json'
hv = subprocess.run([sys.executable, 'heldout_validation.py', src], capture_output=True, text=True).stdout
ex = subprocess.run([sys.executable, 'extras.py', src], capture_output=True, text=True).stdout
D = {}
for ds in ('femnist', 'isic'):
    m = re.search(rf"^{ds}\s+queries=(\d+) pick feasible on seed2: (\d+)/\d+.*?accuracy-first feasible: (\d+)/\d+", hv, re.M)
    q, ok, af = map(int, m.groups())
    b = re.search(rf"^{ds}: binding queries (\d+)/", hv, re.M).group(1)
    s = re.search(rf"^{ds}:.*?\n   vs accuracy-first \(both feasible, different pick, n=(\d+)\): median energy saved (-?\d+)%, time (-?\d+)%", hv, re.M | re.S)
    e = eval(re.search(rf"^{ds} (\{{.*\}})", ex, re.M).group(1))
    ss = int(e['single_seed0'].split('/')[0]); m2 = int(e['mean_of_two'].split('/')[0])
    D[ds] = dict(q=q, hive=q-ok, af=q-af, bind=int(b), n=int(s.group(1)), es=int(s.group(2)), ts=int(s.group(3)),
                 conf=e['conflicts'], confc=e['conflicts_confirmed'], ss=ss, m2=m2)
A = {k: D['femnist'][k] + D['isic'][k] for k in ('q', 'hive', 'af', 'bind', 'conf', 'confc', 'ss', 'm2')}
pct = lambda x, n: f"{round(100*x/n)}\\%"
row = lambda name, f: name + ' & ' + ' & '.join(f(d) for d in (D['femnist'], D['isic'], A)) + r' \\'
L = [r'''\begin{table}[t]
\caption{\add{Held-out validation over the queries with at least one feasible configuration. Each method picks a configuration using seeds 0 and 1, and a violation means that pick misses at least one constraint on held-out seed 2. Savings are medians over queries where HIVE-FL and accuracy-first both pick feasible but different configurations.}}
\label{tab:validation}
\centering
\footnotesize
\setlength{\tabcolsep}{3pt}
\begin{tabular*}{\columnwidth}{@{\extracolsep{\fill}}lccc@{}}
\toprule
 & \textbf{FEMNIST} & \textbf{Fed-ISIC2019} & \textbf{All} \\
\midrule''',
 row('Queries tested', lambda d: str(d['q'])),
 r'\midrule',
 r'\multicolumn{4}{@{}l}{\textit{Constraint violations on held-out seed 2}}\\',
 row('HIVE-FL', lambda d: pct(d['hive'], d['q'])),
 row('Mean of two seeds', lambda d: pct(d['m2'], d['q'])),
 row('Single seed', lambda d: pct(d['ss'], d['q'])),
 row('Accuracy-first', lambda d: pct(d['af'], d['q'])),
 r'\midrule',
 r'\multicolumn{4}{@{}l}{\textit{HIVE-FL savings vs.\ accuracy-first}}\\',
 'Energy to target & ' + ' & '.join(f"{d['es']}\\%" for d in (D['femnist'], D['isic'])) + r' & -- \\',
 'Time to target & ' + ' & '.join(f"{d['ts']}\\%" for d in (D['femnist'], D['isic'])) + r' & -- \\',
 r'''\bottomrule
\end{tabular*}
\end{table}''']
open('table_validation.tex', 'w').write('\n'.join(L) + '\n'); print('\n'.join(L))
