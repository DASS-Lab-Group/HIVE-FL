# HIVE-FL

Interactive system-level design-space exploration for federated vision on a heterogeneous edge cluster
(4 Jetson AGX Orin and 4 Jetson Orin Nano boards, RTX 5070 Ti aggregation server, NVIDIA FLARE 2.4.2). The interactive tool can be accessed at https://hive-fl-explorer-v2.vercel.app 

- `explorer/`: the interactive Explore, Configure and Decide web app (Vite + React), deployed on Vercel.
- `data/hivefl-results-clean.json`: all 78 configurations x 3 seeds (234 runs) on FEMNIST and Fed-ISIC2019,
  one run per configuration and seed, with per-round accuracy, time and energy, per-board telemetry and per-client accuracy.
- `analysis/`: scripts that produce the paper's numbers, figures and tables from the data file.

## Energy
Energy is the board task energy from the on-board INA3221 monitors (10 Hz). On the AGX Orin we sum
VDD_GPU_SOC, VDD_CPU_CV and VIN_SYS_5V0. VDDQ_VDD2_1V8AO is excluded because VIN_SYS_5V0 already includes it
(`analysis/vddq_correct.py` removes its measured per-board share, 7.2-7.9%, from runs logged with all four rails).

## Reproduce the paper
```bash
cd analysis
python vddq_correct.py raw-clean.json tmp.json && python fix_aggregates.py tmp.json ../data/hivefl-results-clean.json
python paper_numbers.py ../data/hivefl-results-clean.json        # numbers quoted in the text
python heldout_validation.py ../data/hivefl-results-clean.json   # held-out seed validation
python extras.py ../data/hivefl-results-clean.json               # baselines and conflicts
python val_table.py ../data/hivefl-results-clean.json            # validation table
python first_cross.py ../data/hivefl-results-clean.json          # first crossing vs stable target
python make_arxiv_figs.py ../data/hivefl-results-clean.json      # figures
python gen_tables.py ../data/hivefl-results-clean.json           # tables
```
The data file is already corrected; the first line is only needed for a new export.

## Run the explorer locally
```bash
cd explorer && npm install && npm run dev
```
