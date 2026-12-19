% EX5  Monte Carlo campaign (uses parfor when the Parallel Computing Toolbox is present).
%      For parallel workers with nothing but MATLAB or GNU Octave (Windows too): run_campaign_workers(<id>, <workers>);
%      in a POSIX shell with Octave, tools/run_campaign.sh <id> <workers> does the same.
% Copyright (c) 2026 Agastya. All rights reserved.
startup_asils
addpath tools
res = run_campaign('mc_slew_img');      % 40 runs of the target slew (short scenario)
asils.viz.campaign(res, '', true);
