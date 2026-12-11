function [set, d] = draw(C, P0, k)
%ASILS.CAMPAIGN.DRAW  Dispersed overrides for Monte Carlo run k.
%   Every run draws from its own stream: seed = C.seed + 7919*k, so run k is
%   the same run whatever machine or worker executes it (SPEC.md 10.2 rule).
%   Returns set (asils.config overrides, the engine's words: engine.<name> for the truth,
%   initial.<path> for the start; the same as tools/engine_campaigns.py draw) and d (the
%   drawn values, for scatter plots). The draws are MATLAB's (twister), the engine's
%   Python's: the same rule and bounds, other numbers. Sensor/actuator part errors are
%   drawn inside the run from the part descriptors (asils.devices.init) with the run's seed.
    rng(C.seed + 7919*k, 'twister');
    set = struct(); d = struct();
    if isfield(C, 'duration_s'), set.engine__duration_s = C.duration_s; end
    U = @(a, b) a + (b - a)*rand;
    ds = C.dispersions; if ~iscell(ds), ds = num2cell(ds); end
    % edge campaign (type = "edge"): run 2j-1 / 2j puts dispersion j at its
    % low / high bound with every other dispersion nominal; run 2n+j puts
    % every dispersion at the bound of the corner the seeded search found
    % for the j-th judged requirement (C.adverse; S13.9, A9, DR-vv-006: the
    % adverse corner is searched, never assumed from the bounds)
    edge = strcmp(asils.util.getf(C, 'type', 'mc'), 'edge');
    which = 0; hi = true; u = [];
    if edge && k <= 2*numel(ds), which = ceil(k/2); hi = mod(k, 2) == 0; end
    if edge && which == 0, u = adverse_(C, ds, k - 2*numel(ds)); end
    for i = 1:numel(ds)
        s = ds{i};
        if edge
            if which > 0 && i ~= which, continue, end
            if which > 0, U = @(a, b) edge_(a, b, hi);
            else, U = @(a, b) edge_(a, b, u(i) == 1); end   % the searched corner's bound for this dispersion
            d.edge_case = which; d.edge_high = double(hi);
        end
        switch s.kind
            case 'inertia'           % each principal moment +/- s.frac (uniform)
                f = 1 + s.frac*(2*rand(3,1) - 1);
                J0 = diag([P0.sc.I(1,1), P0.sc.I(2,2), P0.sc.I(3,3)]);
                if edge
                    % an edge corner that breaks the triangle inequality is moved to the nearest realisable one (dyn_truth_plant)
                    f = asils.models.truthplant.realisable_scale(J0, 1 + s.frac*(2*U(0, 1) - 1)*[1; -1; 1]);
                else
                    f = redraw_inertia_(J0, f, s.frac, C.seed + 7919*k);
                end
                set.engine__inertia_scale = f(:); d.inertia_scale_x = f(1); d.inertia_scale_y = f(2); d.inertia_scale_z = f(3);
            case 'mass'
                v = P0.sc.mass_kg*(1 + s.frac*randn); set.engine__mass_kg = v; d.mass_kg = v;
            case 'cm_offset'         % random direction, magnitude uniform in [lo, hi] x case CP-CM
                u = randn(3,1); u = u/norm(u); m = norm(P0.sc.cm_offset_m)*U(s.lo, s.hi);
                set.engine__cm_offset_m = m*u; d.cm_offset_mm = m*1000;
            case 'residual_dipole'
                u = randn(3,1); u = u/norm(u); m = norm(P0.sc.m_res)*U(s.lo, s.hi);
                set.engine__m_res = m*u; d.residual_dipole_Am2 = m;
            case 'solar_flux'
                v = U(s.lo, s.hi); set.engine__f107 = v; set.engine__f107a = v; d.F107 = v;
            case 'kp'
                v = U(s.lo, s.hi); set.engine__kp = v; set.engine__ap = kp2ap(v); d.Kp = v;
            case 'accommodation'
                v = U(s.lo, s.hi); set.engine__accommodation = v; d.sigma_accom = v;
            case 'reflectivity'
                v = U(s.lo, s.hi); set.engine__refl = v; d.reflectivity = v;
            case 'wind_scale'          % the thermospheric wind's scale (env_wind_model, S12.10c, E15; 1 the stated wind)
                v = U(s.lo, s.hi); set.engine__wind_scale = v; d.wind_scale = v;
            case 'initial_error_deg'
                u = randn(3,1); u = u/norm(u); v = U(s.lo, s.hi);
                set.initial__attitude__axis_body = u; set.initial__attitude__angle_deg = v;
                d.initial_error_deg = v;
            case 'initial_rate_deg_s'
                [lo_, hi_] = range_(s, P0.case);
                v = U(lo_, hi_);
                set.initial__rate__magnitude_deg_s = v; d.initial_rate_deg_s = v;
            case 'epoch_days'          % the season: the mission starts this many days later
                v = U(s.lo, s.hi); set.engine__epoch_days = v; d.epoch_days = v;
            case 'ltan_h'              % the beta angle: the truth orbit's local time of the ascending node
                v = U(s.lo, s.hi); set.engine__ltan_h = v; d.ltan_h = v;
            case 'alt_km'              % the truth orbit's altitude (the flight software keeps the nominal)
                v = U(s.lo, s.hi); set.engine__alt_km = v; d.alt_km = v;
            case 'inertia_products'    % Ixy, Ixz, Iyz, each a fraction of sqrt(I_ii I_jj)
                f = [U(s.lo, s.hi), U(s.lo, s.hi), U(s.lo, s.hi)];
                set.engine__inertia_products = f(:); d.product_xy = f(1); d.product_xz = f(2); d.product_yz = f(3);
            case 'arg_lat_deg'
                v = U(0, 360); set.initial__arg_lat_deg = v; d.arg_lat_deg = v;
            otherwise
                error('asils:campaign:kind', 'unknown dispersion %s', s.kind);
        end
    end
end

function f = redraw_inertia_(J0, f, frac, stream)
%REDRAW_INERTIA_  A5 (DR-vv-002): scales that are not a body (dyn_truth_plant: inertia_realisable) are drawn again from a
%   stream of their own (the run's seed and the attempt), so no other dispersion of the run moves and a draw that was a
%   body is unchanged. The run's own stream is put back after.
    keep = rng;
    for n = 1:1000
        if asils.models.truthplant.inertia_realisable(J0, f(:)), break, end
        rng(stream + 104729*n, 'twister');
        f = 1 + frac*(2*rand(3,1) - 1);
    end
    rng(keep);
    if ~asils.models.truthplant.inertia_realisable(J0, f(:))
        error('asils:campaign:inertia', 'no realisable inertia in 1000 draws (frac %g)', frac);
    end
end

function u = adverse_(C, ds, j)
%ADVERSE_  The bounds (0 low, 1 high) of each dispersion in adverse run j of an edge campaign: the searched corner its
%   adverse list states (tools/engine_campaigns.py adverse_corner); none stated, a dispersion left out or a side that is
%   not lo or hi is refused by name.
    adv = asils.util.getf(C, 'adverse', {});
    if isstruct(adv), adv = num2cell(adv); end
    if j < 1 || j > numel(adv)
        error('asils:campaign:adverse', 'run %d of an edge campaign is an adverse run and it states no searched corner for it (DR-vv-006)', 2*numel(ds) + j);
    end
    corner = adv{j}.corner; u = zeros(1, numel(ds));
    for i = 1:numel(ds)
        kind = ds{i}.kind;
        if ~isfield(corner, kind) || ~any(strcmp(corner.(kind), {'lo', 'hi'}))
            error('asils:campaign:adverse', 'the adverse corner for %s puts %s at no bound: every dispersion at lo or hi (DR-vv-006)', adv{j}.metric, kind);
        end
        u(i) = strcmp(corner.(kind), 'hi');
    end
end

function v = edge_(a, b, hi)
    if hi, v = b; else, v = a; end
end

function ap = kp2ap(Kp)
%KP2AP  The standard Kp -> ap table, nearest node: the propagator's kp2ap
%   (atmos.spaceweather). ap ends at 400 (Kp 9).
    kpv = [0 .33 .67 1 1.33 1.67 2 2.33 2.67 3 3.33 3.67 4 4.33 4.67 5 5.33 5.67 6 6.33 6.67 7 7.33 7.67 8 8.33 8.67 9];
    apv = [0 2 3 4 5 6 7 9 12 15 18 22 27 32 39 48 56 67 80 94 111 132 154 179 207 236 300 400];
    ap = interp1(kpv, apv, max(0, min(9, Kp)), 'nearest');
end

function [lo, hi] = range_(s, c)
% A dispersion's range: its own lo and hi, or (from_case) the range the case states for that line (its lo and hi columns), else the
% developer's proposal's (marked unconfirmed in the case), else refused by name (S12.12, Y15; the same as tools/common.py case_span).
    if ~isfield(s, 'from_case'), lo = s.lo; hi = s.hi; return, end
    f = strrep(s.from_case, '.', '_');
    if isfield(c.lo, f) && isfinite(c.lo.(f)) && isfinite(c.hi.(f))
        lo = c.lo.(f); hi = c.hi.(f);
    elseif isfield(c.proposals, f) && isfinite(c.proposals.(f).lo) && isfinite(c.proposals.(f).hi)
        lo = c.proposals.(f).lo; hi = c.proposals.(f).hi;
    else
        error('asils:campaign:range', 'the dispersion draws %s from the case, which states no range for it (lo and hi) and proposes none', s.from_case);
    end
end
