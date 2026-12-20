function ok = run_all_tests()
%RUN_ALL_TESTS  Unit and integration tests of the TRI-NETRA ADCS SILS.
%   >> startup_asils; addpath tests; run_all_tests
%   Each test prints PASS/FAIL with the number it checked. Each runs from its own seed
%   (rng(1000 + its position)), so a random test draws the same numbers every time.
%   The models and the flight software are the design's (+asils/+models, +asils/+alg, generated):
%   these tests hold the twin's runner around them (the tick, the bus, the units, the set-up, the
%   metrics, the campaigns) and the physics they give, and the twin against the engine value for value.
%   Copyright (c) 2026 Agastya. All rights reserved.
    T = {@t_quat, @t_kinematics, @t_sso_start, @t_case, @t_scenario_fits, @t_igrf, @t_shadow, ...
         @t_torques, @t_plant_conservation, @t_cmg_plant, @t_mekf, @t_quest, @t_lqr_blob, ...
         @t_fmr_spin_down, @t_cmg_steering, @t_hal_link, @t_hal_codec, @t_select, @t_gen_bdot, @t_sun_spin_law, @t_sun_guidance, ...
         @t_sun_model, @t_st_chain, @t_sun_chain, @t_blob_decode, ...
         @t_sizing, @t_mass, @t_requirements, @t_modes_table, @t_leap_status, @t_epoch_span, @t_environment_block, @t_facet_drag, @t_wind, @t_orbit_vs_pop, @t_field_interp, @t_field_error, @t_sw_source, @t_short_runs, @t_campaign_draw, @t_metrics_evaluate, @t_flex_plant, ...
         @t_solution_scenario, @t_coil_lag, @t_wheel_motor, @t_st_moon_blind, @t_gps_latency, @t_earth_radiation, ...
         @t_fidelity_refused, @t_chains_from_part, @t_streams, @t_checkpoint, @t_shell, @t_platform, @t_engine_parity, @t_physics_vectors, ...
         @test_trinetra_open};
    n = 0;
    for i = 1:numel(T)
        name = func2str(T{i});
        rng(1000 + i);                       % every test seeded: a failure replays exactly
        try
            msg = T{i}();
            fprintf('PASS  %-24s %s\n', name, msg); n = n + 1;
        catch e
            fprintf('FAIL  %-24s %s\n', name, e.message);
        end
    end
    ok = n == numel(T);
    fprintf('%d / %d tests passed\n', n, numel(T));
end

function m = t_quat()
    a = asils.quat.norm(randn(4,1)); b = asils.quat.norm(randn(4,1));
    e = norm(asils.quat.dcm(asils.quat.mult(a,b)) - asils.quat.dcm(b)*asils.quat.dcm(a));
    q = asils.quat.fromdcm(asils.quat.dcm(a)); e2 = min(norm(q - a), norm(q + a));
    assert(e < 1e-12 && e2 < 1e-12, 'composition %.2e, dcm round trip %.2e', e, e2);
    e3 = norm(asils.la.dcm(a) - asils.alg.math.dcm(a));
    assert(e3 == 0, 'the toolbox''s dcm is the flight algorithms'' (%.2e)', e3);
    m = sprintf('composition %.1e, round trip %.1e; la = alg dcm', e, e2);
end

function B = body_(I, geo)
    if nargin < 2, geo = asils.models.rotors.rotor_geometry(zeros(8, 3), zeros(4, 3), zeros(8, 1), 0, 0); end
    B = asils.plant.body(I, geo, []);
end

function x = state_(q, w)
    x = asils.models.rigidbody.PlantState_zero(); x.q = q; x.w = w;
end

function m = t_kinematics()
    % inertially fixed vector seen from a body spinning at w: v_B' = -w x v_B
    q = asils.quat.norm(randn(4,1)); w = [0.01; -0.02; 0.03]; dt = 1e-3; v = [1; 2; 3];
    x1 = asils.plant.step(state_(q, w), dt, body_(eye(3)), zeros(3,1), zeros(8,1), zeros(4,1));
    d_num = (asils.la.dcm(x1.q)*v - asils.la.dcm(q)*v)/dt;
    d_ana = -cross(w, asils.la.dcm(q)*v);
    assert(norm(d_num - d_ana) < 1e-4, 'mismatch %.2e', norm(d_num - d_ana));
    m = sprintf('dv/dt error %.1e', norm(d_num - d_ana));
end

function m = t_sso_start()
    % env's sso_initial (S12.10b): the node is the mean Sun's right ascension plus the LTAN's angle from noon, and the start is
    % the MEAN elements converted to the osculating state. The expected mean Sun is the sidereal-time relation, GMST = RA(mean
    % Sun) + 12 h + UT (Meeus 12.4), brought to J2000 by Meeus 21's rotation (zeta, z, theta) in the Octave test, the Rust
    % test's oracle again (adcs-pop tests/mean_start.rs): 2027-02-11 12 h UTC, JD 2461448.0.
    jd = 2461448.0;
    T = (jd - 2451545.0)/36525;
    gmst = 280.46061837 + 360.98564736629*(jd - 2451545.0) + 0.000387933*T^2 - T^3/38710000;
    ut = 360*mod(jd + 0.5, 1);
    ra_date = mod(gmst - 180 - ut, 360)*pi/180;
    s_ = pi/180/3600;
    zeta = (2306.2181*T + 0.30188*T^2 + 0.017998*T^3)*s_;
    z_   = (2306.2181*T + 1.09468*T^2 + 0.018203*T^3)*s_;
    th   = (2004.3109*T - 0.42665*T^2 - 0.041833*T^3)*s_;
    % the equator-of-date point back to J2000: the transpose of the rotation Meeus's equations make of J2000 unit vectors
    img = @(a, d) deal_(a, d, zeta, z_, th);
    P = [img(0, 0), img(pi/2, 0), img(0, pi/2)];          % columns: the images of x, y, z of J2000
    vj = P'*[cos(ra_date); sin(ra_date); 0];
    ra_mean = mod(atan2(vj(2), vj(1))*180/pi, 360);
    [r, v, raan] = asils.models.forcemodel.sso_initial(jd, 550, 0, 97.593, 10.5, 0, 0);
    want = mod(ra_mean + (10.5 - 12)*15, 360);
    assert(abs(mod(raan*180/pi - want + 180, 360) - 180) < 0.01, 'RAAN %.4f deg vs %.4f', raan*180/pi, want);
    % the osculating a is the mean a plus 3/2 J2 Re^2/a sin^2 i (Lagrange's equation, cos 2u = 1 at u = 0)
    K = asils.models.de440.de440_constants();
    a_mean = K.re_earth + 550e3;
    a_osc = 1/(2/norm(r) - dot(v, v)/K.mu_earth);
    j2 = 1.0826e-3;
    want_da = 1.5*j2*6378136.3^2/a_mean*sind(97.593)^2;
    assert(abs((a_osc - a_mean) - want_da) < 0.02*want_da, 'osculating a - mean a %.1f m vs %.1f m', a_osc - a_mean, want_da);
    m = sprintf('RAAN %.2f deg at LTAN 10:30 from the mean Sun; osculating a %.0f m above the mean (closed form %.0f)', raan*180/pi, a_osc - a_mean, want_da);
end

function p = deal_(a, d, zeta, z_, th)
    A = cos(d)*sin(a + zeta);
    B = cos(th)*cos(d)*cos(a + zeta) - sin(th)*sin(d);
    C = sin(th)*cos(d)*cos(a + zeta) + cos(th)*sin(d);
    ra = atan2(A, B) + z_;  de = asin(C);
    p = [cos(de)*cos(ra); cos(de)*sin(ra); sin(de)];
end

function m = t_case()
    c1 = asils.case.read(fullfile(asils.util.root(), 'cases', 'ais_3u.csv'));
    c2 = asils.case.read(fullfile(asils.util.root(), 'cases', 'ais_img_3u.csv'));
    assert(c1.v.orbit_alt == 550 && c1.v.orbit_ltan == 6 && c2.v.orbit_ltan == 10, 'orbit keys');
    assert(c1.v.req_ape == 10 && abs(c2.v.req_ape - 0.01) < 1e-12, 'requirement keys');
    f = [tempname '.csv']; fid = fopen(f, 'w');
    fprintf(fid, 'section,key,label,unit,value,lo,hi,level,note\nmeta,meta.schema,,,adcs-case/9,,,,\n'); fclose(fid);
    refused = false; try, asils.case.read(f); catch, refused = true; end
    delete(f); assert(refused, 'a wrong schema was not refused');
    m = 'both cases read; wrong schema refused';
end

function m = t_scenario_fits()
    % B1 (docs/PLAN_3_0.md, D3; the engine's tests/inputs.rs a_scenario_flies_on_any_case_its_product_fits): a scenario's case is
    % its default, not a lock. detumble_ais flies on ais_img_3u (its product TRN-P-3U-AIS fits cubesat_3u), and on a case of a
    % class its product does not fit it is refused by name.
    R = asils.util.root(); f = [tempname() '.csv']; c = onCleanup(@() delete(f));
    P = asils.config('detumble_ais', fullfile(R, 'cases', 'ais_img_3u.csv'), struct());
    assert(strcmp(P.case.id, 'ais_img_3u'), 'flown on %s', P.case.id);
    txt = regexprep(fileread(fullfile(R, 'cases', 'ais_3u.csv')), '(meta,meta\.class,[^,]*,[^,]*,)[^,]*', '$1cubesat_6u');
    fid = fopen(f, 'w'); fwrite(fid, txt); fclose(fid);
    words = 'scenario detumble_ais does not fit case ais_3u: its product TRN-P-3U-AIS fits cubesat_3u, and the case is a cubesat_6u';
    try
        asils.config('detumble_ais', f, struct());
        error('accepted');
    catch e
        assert(~isempty(strfind(e.message, words)), 'refused, but: %s', e.message);
    end
    m = 'detumble_ais flown on ais_img_3u; on a 6U case refused by name';
end

function m = t_requirements()
%T_REQUIREMENTS  S12.12 (Y14, Y15, Y17; DR-design-004, DR-gdn-002, DR-design-005): a developer's reference value is a proposal row, not a stated
%   value; the sizing refuses every blank it needs by name; the slew is cycloidal; the campaign draws the tip-off within the case's range.
    root = asils.util.root();
    % S13.16: the owner has since stated mission.w0 (10, 1..30), req.ake and req.detumble in ais_3u.csv, so the rules are held on
    % a copy of the case with the nine keys blank and the tip-off as a proposal row, as the engine's requirements_case.rs does
    blanks = {'req.dump', 'req.ake', 'req.detumble', 'req.slew', 'req.wmax', 'mission.sangle', 'mission.spd', 'mission.life', 'mission.w0'};
    src = fileread(fullfile(root, 'cases', 'ais_3u.csv')); lines = strsplit(src, "\n"); keep = {};
    for i = 1:numel(lines)
        parts = strsplit(lines{i}, ','); key = ''; if numel(parts) >= 2, key = parts{2}; end
        if isempty(lines{i}) || any(strcmp(key, blanks)) || any(strcmp(key, strcat('proposal.', blanks))), continue; end
        keep{end + 1} = lines{i};
    end
    for k = 1:numel(blanks)
        keep{end + 1} = sprintf('%s,%s,%s,,,,,,not stated', strtok(blanks{k}, '.'), blanks{k}, blanks{k});
    end
    keep{end + 1} = 'proposal,proposal.mission.w0,Tip-off proposed,DegreePerSecond,10.0,0,30,,the developer''s';
    f = [tempname '.csv']; fid = fopen(f, 'w'); fprintf(fid, '%s\n', keep{:}); fclose(fid); cleanup = onCleanup(@() delete(f));
    c = asils.case.read(f);
    assert(isnan(c.v.mission_w0) && ~isfield(c.v, 'proposal_mission_w0'), 'a proposal is not a stated value');
    [x, u] = asils.case.flown(c, 'mission.w0'); assert(x == 10 && u, 'the proposal is flown, marked unconfirmed');
    [x, u] = asils.case.flown(c, 'req.ape'); assert(x == 10 && ~u, 'a stated value is flown as stated');
    assert(c.proposals.mission_w0.lo == 0 && c.proposals.mission_w0.hi == 30, 'the tip-off proposal is the range 0 to 30');
    msg = ''; try, asils.sizing.demand(f); catch e, msg = e.message; end
    for key = {'req.dump', 'req.ake', 'req.detumble', 'req.slew', 'req.wmax', 'mission.sangle', 'mission.spd', 'mission.life', 'mission.w0'}
        assert(~isempty(strfind(msg, key{1})), 'the sizing does not name %s: %s', key{1}, msg);
    end
    [w, a] = asils.models.sizedemand.slew_cycloid(30*pi/180, 60);
    assert(abs(w - 2*(30*pi/180)/60) < 1e-15, 'the cycloid peaks at 2 theta/T');
    assert(abs(a/(4*(30*pi/180)/3600) - pi/2) < 1e-12, 'pi/2 times the bang-bang acceleration');
    assert(asils.models.sizedemand.slew_profile() == 1, 'cycloidal');
    C = struct('seed', 7, 'dispersions', {{struct('kind', 'initial_rate_deg_s', 'from_case', 'mission.w0')}});
    lo = Inf; hi = -Inf;
    for k = 1:100
        [set, ~] = asils.campaign.draw(C, struct('case', c), k);
        v = set.initial__rate__magnitude_deg_s; lo = min(lo, v); hi = max(hi, v);
    end
    assert(lo >= 0 && hi <= 30 && hi > 25 && lo < 5, 'the tip-off is drawn within the proposal range 0 to 30 (%g to %g)', lo, hi);
    C.dispersions = {struct('kind', 'initial_rate_deg_s', 'from_case', 'req.dump')};
    msg = ''; try, asils.campaign.draw(C, struct('case', c), 1); catch e, msg = e.message; end
    assert(~isempty(strfind(msg, 'req.dump')), 'a range the case does not give is refused by name');
    m = 'proposals not stated, flown marked; sizing refuses 9 blanks by name; cycloidal; tip-off drawn within 0..30';
end

function m = t_igrf()
    % the field against the design's published vectors (fsw/tests/pcode_vectors.txt, the interpreter's draws of
    % frames::igrf_gh and frames::igrf_ned): the table at each date, then the synthesis from each vector's coefficients
    here = fileparts(mfilename('fullpath'));
    L = vector_lines_(fullfile(here, '..', '..', 'fsw', 'tests', 'pcode_vectors.txt'), {'frames::igrf_gh', 'frames::igrf_ned'});
    ng = 0; nb = 0; dg = 0; db = 0;
    for i = 1:numel(L)
        x = L{i}.x; y = L{i}.y;
        if strcmp(L{i}.name, 'frames::igrf_gh')
            gh = asils.models.frames.igrf_gh(x(1));
            dg = max(dg, max(abs(gh - y))); ng = ng + 1;
            assert(isequal(gh, y), 'IGRF table at %.4f differs from the design''s vector by %.3g nT', x(1), max(abs(gh - y)));
        else
            b = asils.models.frames.igrf_ned(x(1:195), x(196), x(197), x(198), x(199));
            db = max(db, max(abs(b(:) - y))); nb = nb + 1;
            assert(max(abs(b(:) - y)) < 1e-6, 'field %.3g nT off the design''s vector', max(abs(b(:) - y)));
        end
    end
    assert(ng >= 5 && nb >= 5, 'the design''s IGRF vectors were not found (%d table, %d field)', ng, nb);
    g2 = asils.alg.frames.igrf_gh(2025.0);
    assert(isequal(asils.models.frames.igrf_gh(2025.0), g2), 'the truth''s and the flight software''s IGRF coefficients are one table');
    % the twin's field against the committed IGRF-14 reference (tests/data/igrf14_reference.txt, S12.6, TS1(f)): 50 points of two
    % independent implementations, ppigrf 2.1.0 and pyIGRF14 1.0.4, at degree 13 (the truth's package, asils.models) and cut to
    % degree 10 (the flight software's, asils.alg), each within 1 nT, the packages within 0.01 nT of each other
    R = read_igrf14_reference_(fullfile(here, '..', '..', 'tests', 'data', 'igrf14_reference.txt'));
    assert(size(R, 1) == 50, 'the IGRF-14 reference has %d points, not 50', size(R, 1));
    w13 = 0; w10 = 0; spread = 0;
    fn = {@asils.models.frames.igrf_gh, @asils.models.frames.igrf_ned; @asils.alg.frames.igrf_gh, @asils.alg.frames.igrf_ned};
    names = {'models', 'alg'};
    for i = 1:size(R, 1)
        yr = R(i, 1); lat = R(i, 2) * pi / 180; lon = R(i, 3) * pi / 180; alt = R(i, 4); c = R(i, 5:16);
        for pk = 1:2
            gh = fn{pk, 1}(yr);
            b13 = fn{pk, 2}(gh, lat, lon, alt, 13); b10 = fn{pk, 2}(gh, lat, lon, alt, 10);
            for who = 0:1
                e13 = max(abs(b13(:) - c(1 + 3 * who:3 + 3 * who).')); e10 = max(abs(b10(:) - c(7 + 3 * who:9 + 3 * who).'));
                assert(e13 < 1 && e10 < 1, 'point %d (%s): %.4f nT at degree 13, %.4f nT at degree 10 from package %d', i, names{pk}, e13, e10, who + 1);
                w13 = max(w13, e13); w10 = max(w10, e10);
            end
        end
        spread = max([spread, abs(c(1:3) - c(4:6)), abs(c(7:9) - c(10:12))]);
    end
    assert(spread < 0.01, 'the two packages differ by %.4f nT', spread);
    m = sprintf('%d table and %d synthesis vectors of the design (worst %.1e nT, %.1e nT); IGRF-14 reference, 50 points: %.4f nT at degree 13, %.4f nT at degree 10', ng, nb, dg, db, w13, w10);
end

function R = read_igrf14_reference_(file)
    % the rows of tests/data/igrf14_reference.txt (# lines are comments): year lat lon alt, then 12 numbers (north east down of ppigrf 13,
    % pyIGRF14 13, ppigrf 10, pyIGRF14 10)
    fid = fopen(file); assert(fid > 0, 'cannot open %s', file); c = onCleanup(@() fclose(fid));
    R = zeros(0, 16);
    while true
        ln = fgetl(fid); if ~ischar(ln), break; end
        if isempty(strtrim(ln)) || ln(1) == '#', continue; end
        v = sscanf(ln, '%f').';
        assert(numel(v) == 17, 'a row of the IGRF-14 reference holds %d numbers, not 17', numel(v));
        R(end + 1, :) = v(2:end); %#ok<AGROW>
    end
end

function L = vector_lines_(file, names)
    % the lines of the design's vector file for these names: inputs x and outputs y (IEEE-754 bits, hex)
    L = {}; fid = fopen(file); assert(fid > 0, 'cannot open %s', file); c = onCleanup(@() fclose(fid));
    while true
        ln = fgetl(fid); if ~ischar(ln), break; end
        t = strsplit(strtrim(ln), ' ');
        if numel(t) < 6 || ~any(strcmp(t{1}, names)), continue; end
        nx = str2double(t{4}); ny = str2double(t{5});
        v = zeros(nx + ny, 1);
        for k = 1:nx + ny, v(k) = hex2num(t{5 + k}); end
        L{end + 1} = struct('name', t{1}, 'x', v(1:nx), 'y', v(nx + 1:end)); %#ok<AGROW>
    end
end

function m = t_shadow()
    % a sweep across the shadow's edge: the Sun on +x, a 7000 km circular orbit, phi from the anti-Sun axis. The edges
    % are the cone's geometry (Sun and Earth discs of apparent radii a and b, their centres phi apart, the Sun at
    % infinity to 0.003 deg): the umbra ends at phi = b - a, the penumbra at b + a, half lit where the limb crosses
    % the Sun's centre, phi = b. A shifted edge or a changed radius moves them. The Earth is POP's fine one (S12.10a, E11):
    % in the equator's plane its radius is the equatorial 6378137 m plus the opaque atmosphere's 12 km.
    f = @asils.models.shadow.shadow_fraction; s = [1.496e11; 0; 0]; r = 7e6;
    a = asin(6.957e8/norm(s - [-r; 0; 0])); b = asin((6378137 + 12000)/r);
    phi = (62:0.002:70)*pi/180;
    nu = zeros(size(phi));
    for k = 1:numel(phi), nu(k) = f(r*[-cos(phi(k)); sin(phi(k)); 0], s); end
    tol = 0.01*pi/180;
    assert(all(diff(nu) >= -1e-12), 'the sunlit fraction is not monotone across the edge');
    first_lit = phi(find(nu > 0, 1)); full = phi(find(nu >= 1, 1));
    k = find(nu > 0 & nu < 1); half = interp1(nu(k), phi(k), 0.5);
    assert(abs(first_lit - (b - a)) < tol, 'umbra ends at %.4f deg, geometry %.4f', first_lit*180/pi, (b - a)*180/pi);
    assert(abs(full - (b + a)) < tol, 'penumbra ends at %.4f deg, geometry %.4f', full*180/pi, (b + a)*180/pi);
    assert(abs(half - b) < tol, 'half lit at %.4f deg, geometry %.4f', half*180/pi, b*180/pi);
    assert(f([-r; 0; 0], s) == 0 && f([0; r; 0], s) == 1, 'deep umbra 0 / quadrature 1');
    m = sprintf('edge at %.4f deg (umbra %.4f, penumbra %.4f), geometry %.4f', half*180/pi, first_lit*180/pi, full*180/pi, b*180/pi);
end

function G = facets_(box, cm)
    G = asils.models.facets.facets_box(box(:), cm(:), 0.8, 0.8, 0.05, 0.6, 0.5);
end

function m = t_torques()
    G = facets_([0.34 0.1 0.1], [0;0;0]); I = diag([0.0067 0.042 0.042]); q = [0;0;0;1];
    p = asils.env.torques(q, [7e6;0;0], [0;7500;0], [2e-5;0;0], [1.5e11;0;0], 1, 4.5e-6, 1e-12, I, G, [0;0;0], 3.986e14, [1 1 1 1], zeros(3, 1));
    assert(norm(p(:,1)) < 1e-15, 'GG on a principal axis %.2e', norm(p(:,1)));
    assert(norm(p(:,2)) < 1e-15 && norm(p(:,3)) < 1e-15, 'symmetric box about its CM must see no aero/SRP torque');
    G = facets_([0.34 0.1 0.1], [0; 0; 0.02]);
    p = asils.env.torques(q, [7e6;0;0], [0;7500;0], [2e-5;0;0], [1.5e11;0;0], 1, 4.5e-6, 1e-12, I, G, [0;0;0], 3.986e14, [1 1 1 1], zeros(3, 1));
    assert(norm(p(:,2)) > 0, 'offset CM must give aero torque');
    m = sprintf('GG/aero/SRP symmetry held; aero with 2 cm offset %.2e N m', norm(p(:,2)));
end

function [geo, x] = wheels_()
    a0 = zeros(8, 3); a0(1:3, :) = eye(3);
    geo = asils.models.rotors.rotor_geometry(a0, zeros(4, 3), zeros(8, 1), 3, 0);
    x = asils.models.rigidbody.PlantState_zero();
end

function m = t_plant_conservation()
    I = diag([0.0067 0.042 0.043]); [geo, x] = wheels_(); B = body_(I, geo);
    x.q = asils.quat.norm(randn(4,1)); x.w = 0.1*randn(3,1); x.h(1:3) = 1e-3*randn(3,1);
    Hi = @(x) asils.la.dcm(x.q).'*asils.models.momentum.total_momentum(x, I, geo, B.flex);
    H0 = Hi(x);
    for k = 1:1000, x = asils.plant.step(x, 0.1, B, zeros(3,1), zeros(8,1), zeros(4,1)); end
    e = norm(Hi(x) - H0)/norm(H0);
    assert(e < 1e-6, 'inertial momentum drift %.2e', e);
    m = sprintf('100 s torque-free: inertial |dH|/|H| = %.1e', e);
end

function m = t_cmg_plant()
    % gimballing a CMG pyramid exchanges momentum with the body: the INERTIAL total momentum stays constant
    pr = asils.product.load('TRN-P-3U-CMG'); X = pr.mex.rec;
    geo = asils.models.rotors.rotor_geometry(X.a0, X.g, X.gi, X.n, X.ng); I = diag([0.0067 0.042 0.043]); B = body_(I, geo);
    x = asils.models.rigidbody.PlantState_zero(); x.q = asils.quat.norm(randn(4,1)); x.h = X.h0;
    Hi = @(x) asils.la.dcm(x.q).'*asils.models.momentum.total_momentum(x, I, geo, B.flex);
    H0 = Hi(x);
    for k = 1:200, x = asils.plant.step(x, 0.05, B, zeros(3,1), zeros(8,1), [0.3; -0.2; 0.1; 0.4]); end
    e = norm(Hi(x) - H0); w = norm(x.w);
    assert(e < 1e-9 && w > 1e-3, 'dH %.2e, body rate %.2e', e, w);
    m = sprintf('10 s of gimballing: |dH_inertial| = %.1e, body rate %.3f deg/s', e, w*180/pi);
end

function m = t_mekf()
    % consistency of the flight software's MEKF (mekf_init, mekf_predict, mekf_vector) over runs: with the truth drawn
    % from the filter's own noise model (gyro angle walk arw, rate walk rrw, vector noise sg), the normalised
    % estimation error squared e'P^-1 e of the 6 states (attitude error 2 vec(q_true^-1 q_est), bias error
    % b_est - b_true) averages its dimension, 6. Six independent runs of 300 steps, 20 samples each after 100 steps
    % of settling: the mean is held to 3.5 .. 10 (a covariance too small by 5 gives ~30, too large by 5 ~1.5).
    arw = 1e-5; rrw = 1e-7; dt = 0.1; sg = 1e-3; r1 = [1;0;0]; r2 = [0;0.6;0.8]; w = [0.01; -0.02; 0.015];
    nees = [];
    for run = 1:6
        qt = asils.quat.norm(randn(4,1)); bt = 2e-4*randn(3,1);
        [qk, b, P] = asils.alg.estimation.mekf_init(asils.quat.norm(qt + [0.05;0;0;0]), 0.1, 1e-3);
        for k = 1:300
            qt = asils.quat.norm(asils.quat.mult(qt, asils.quat.fromrotvec(w*dt)));
            bt = bt + rrw*sqrt(dt)*randn(3,1);
            [qk, P] = asils.alg.estimation.mekf_predict(qk, b, P, arw, rrw, w + bt + (arw/sqrt(dt))*randn(3,1), dt, false);
            [qk, b, P] = asils.alg.estimation.mekf_vector(qk, b, P, asils.la.dcm(qt)*r1 + sg*randn(3,1), r1, sg, 0);
            [qk, b, P] = asils.alg.estimation.mekf_vector(qk, b, P, asils.la.dcm(qt)*r2 + sg*randn(3,1), r2, sg, 0);
            if k > 100 && mod(k, 10) == 0
                dq = asils.quat.mult(asils.quat.conj(qt), qk); e = [2*sign(dq(4))*dq(1:3); b - bt];
                nees(end + 1) = e.'*(P\e); %#ok<AGROW>
            end
        end
    end
    mu = mean(nees);
    assert(mu > 3.5 && mu < 10, 'mean NEES %.2f over %d samples; consistent is 6', mu, numel(nees));
    m = sprintf('mean NEES %.2f over %d samples (6 states, held 3.5 .. 10)', mu, numel(nees));
end

function m = t_quest()
    q = asils.quat.norm(randn(4,1)); r = randn(8, 3); r = r./sqrt(sum(r.^2, 2));
    b = (asils.la.dcm(q)*r.').';
    bv = zeros(16, 3); rv = bv; bv(1:8, :) = b; rv(1:8, :) = r; w = zeros(16, 1); w(1:8) = 1;
    qe = asils.alg.estimation.quest(bv, rv, w, 8); e = asils.quat.angle(q, qe);
    assert(e < 1e-9, 'QUEST error %.2e rad', e);
    m = sprintf('q-method on 8 exact stars: %.1e rad', e);
end

function m = t_lqr_blob()
    % the LQR gains the engine puts in the blob (its Riccati solve of fswrw's weights) stabilise each axis
    P = asils.config('fine_hold_img_lqr', 'cases/ais_img_3u.csv', struct()); p = P.fsw; I = diag(p.J);
    worst = -Inf;
    for ax = 1:3
        A = [0 1 0; 0 0 1; 0 0 0] - [0; 0; 1/I(ax)]*p.rw_Klqr(ax, :);
        worst = max(worst, max(real(eig(A))));
    end
    assert(p.rw_law == 1 && worst < 0, 'law %d, worst closed-loop pole %.3g', p.rw_law, worst);
    m = sprintf('blob LQR law, every axis stable (slowest pole %.3g 1/s)', worst);
end

function m = t_fmr_spin_down()
    pr = asils.product.load('TRN-P-3U-FMR'); X = pr.mex.rec;
    assert(abs(X.t_sd(1) - 0.755) < 0.01, 'T_sd %.3f s', X.t_sd(1));
    assert(abs(X.h_max(1) - 1.0e-3) < 5e-5, 'h_max %.2e', X.h_max(1));
    m = sprintf('ring spin-down %.3f s (IDMAS 0.75 s), h_max %.2e N m s', X.t_sd(1), X.h_max(1));
end

function m = t_cmg_steering()
    pr = asils.product.load('TRN-P-3U-CMG'); X = pr.mex.rec; d = [0.1; -0.2; 0.3; 0.05];
    a = asils.alg.allocation.rotor_axes(X.n, X.a0, X.gi, X.g, d);
    tau = [1e-4; -2e-4; 5e-5]; h = zeros(8, 1); h(1:4) = X.h0(1:4);
    [gd, ~] = asils.alg.allocation.steer_sr(tau, a, h, X.n, X.ng, X.gi, X.g, 1.5, 1e-12, 10, false);
    got = zeros(3,1);
    for i = 1:4, got = got - h(i)*gd(i)*cross(X.g(X.gi(i), :).', a(:, i)); end
    e = norm(got - tau)/norm(tau);
    assert(e < 1e-3, 'steering torque error %.2e', e);
    m = sprintf('SR steering delivers the torque to %.1e relative', e);
end

function m = t_hal_link()
    % the OILS/HILS link's frames carry the bus whole: sensors (registers, UART bytes, CAN frames) and commands
    B = asils.hal.bus(); B.now_ns = 123456789012; B.mag = (1:7)'; B.gyro = (11:23)'; B.sun = (31:37)'; B.es = [];
    B.uart{2} = 1:40; B.uart{3} = 50:70; B.can_rx = [512, 8, 1:8; 513, 8, 9:16];
    B2 = asils.hal.link('unpack_sensors', asils.hal.link('pack_sensors', B), asils.hal.bus());
    assert(B2.now_ns == B.now_ns && isequal(B2.mag, B.mag) && isequal(B2.gyro, B.gyro) && isequal(B2.sun, B.sun) && isempty(B2.es), 'registers');
    assert(isequal(B2.uart{2}, B.uart{2}) && isequal(B2.uart{3}, B.uart{3}) && isequal(B2.can_rx, B.can_rx), 'UART and CAN');
    B.pwm = [-32767; 5; 32767; 0; 0; 0; 0; 1]; B.can_tx = [256, 2, 255, 127, 0 0 0 0 0 0; 768, 8, 1:6, 0, 0];
    B3 = asils.hal.link('unpack_commands', asils.hal.link('pack_commands', B), asils.hal.bus());
    assert(isequal(B3.pwm, B.pwm) && isequal(B3.can_tx, B.can_tx), 'commands');
    m = 'sensor and command frames round-trip byte for byte';
end

function m = t_hal_codec()
    % the emulators' bytes are what the flight drivers read: a value through emucodec, the framing and drv_read
    s = asils.models.emucodec.emu_scale();
    b = [2e-5; -1.234e-5; 3.3e-5]; w = [0.01; -0.02; 0.003]; q = asils.quat.norm([0.1; -0.2; 0.3; 0.9]);
    r = [6.9e6; 1.2e5; -3e4]; v = [10; 7600; 5];
    st = zeros(96, 1); f = asils.hal.st_frame([true; false], [q.'; 0 0 0 1], 2, s); st(1:numel(f)) = f;
    gp = zeros(96, 1); f2 = asils.hal.gps_frame(true, r, v, s); gp(1:numel(f2)) = f2;
    tm = asils.hal.rotor_tm(0, 1.234e-3, 0, s);
    [mok, bm, gok, wm, ~, ~, ~, ~, sok, sv, qs, pok, rr, vv, h] = asils.alg.drivers.drv_read( ...
        asils.hal.regs(true, asils.models.emucodec.mag_counts(b, s)), asils.hal.gyro_resp(true, w, s), zeros(7,1), zeros(7,1), ...
        st, numel(f), gp, numel(f2), [tm(1); zeros(7,1)], [8; zeros(7,1)], [tm(3:10); zeros(7,8)], 1, true, false, false, true, true, 1, zeros(8,1));
    assert(mok && gok && sok && pok && sv(1) && ~sv(2), 'flags');
    assert(max(abs(bm - b)) <= s.mag && max(abs(wm - w)) <= s.gyro && max(abs(qs(1, :).' - q)) <= s.q, 'values within one count');
    assert(max(abs(rr - r)) <= s.pos && max(abs(vv - v)) <= s.vel && abs(h(1) - 1.234e-3) <= s.h, 'GNSS and rotor');
    pl = double(f(4:end-2)); c = asils.hal.crc16(pl); pad = zeros(64, 1); pad(1:numel(pl)) = pl;
    assert(c == asils.alg.drivers.crc16(pad, numel(pl)), 'the rig''s CRC is the drivers''');
    m = 'every value within one count through the drivers; the CRCs agree';
end

function m = t_select()
%T_SELECT  The registry resolves every slot and refuses hardware it cannot fly.
    P = asils.config('fine_hold_img', 'cases/ais_img_3u.csv', struct('seed', 1));
    a = P.fsw.alg;
    assert(strcmp(a.pointing, 'pid') && strcmp(a.allocation, 'rotor_pinv') && strcmp(a.detumble, 'bdot_gyro'), 'defaults');
    P = asils.config('fine_hold_cmg', 'cases/ais_img_3u.csv', struct('seed', 1));
    assert(strcmp(P.fsw.alg.allocation, 'cmg_sr'), 'CMG allocation %s', P.fsw.alg.allocation);
    refused = false;
    try
        asils.config('nadir_hold_ais', 'cases/ais_3u.csv', struct('seed', 1, 'set', struct('fsw__algorithms__pointing', 'pid')));
    catch e
        refused = ~isempty(strfind(e.message, 'cannot fly'));
    end
    assert(refused, 'a wheel law on a coils-only bus was not refused');
    m = 'defaults per product, CMG steering picked, wheel law refused on coils-only bus';
end

function m = t_gen_bdot()
%T_GEN_BDOT  L1 with w_d = 0 is plain B-dot; with w_d it drives the rate to w_d.
    B = [2e-5; -1e-5; 3e-5]; w = [0.05; -0.02; 0.1];
    m0 = asils.alg.control.gen_bdot(B, -cross(w, B), zeros(3,1), 1e6);
    assert(dot(cross(m0, B), w) < 0, 'plain B-dot does not remove energy');
    wd = [0; 0; 0.1];
    m1 = asils.alg.control.gen_bdot(B, -cross(w, B), wd, 1e6);
    assert(dot(cross(m1, B), w - wd) < 0, 'L1 does not drive toward w_d');
    m = sprintf('dV/dt < 0 for w_d = 0 and w_d = %.2f rad/s e_z', wd(3));
end

function m = t_sun_spin_law()
%T_SUN_SPIN_LAW  L2 (He et al.): the commanded torque never raises the Lyapunov value; E1 turns the coils off in eclipse.
    J = diag([0.0067 0.042 0.042]); k1 = 0.01; k2 = 0.05; spin = 6;
    worst = -Inf;
    for k = 1:200
        B = 3e-5*randn(3,1); w = 0.1*randn(3,1); s = randn(3,1); s = s/norm(s);
        m0 = asils.alg.control.sun_spin(B, w, s, false, J, spin, k1, k2, 0);
        ws = -spin*pi/180; sg = sign(w(3));
        A = cross(B, k1*(J*w - sg*J(3,3)*ws*s) + k2*diag([J(3,3)-J(1,1), J(3,3)-J(2,2), 0])*w);
        worst = max(worst, dot(A, m0));
    end
    assert(worst <= 1e-20, 'A.m0 = %.2e > 0', worst);
    assert(~any(asils.alg.control.sun_spin([1e-5;0;0], [0;0;0.1], [0;0;-1], true, J, spin, k1, k2, 0)), 'E1 eclipse');
    m = sprintf('max A.m0 = %.1e over 200 draws; E1 coils off', worst);
end

function m = t_sun_guidance()
%T_SUN_GUIDANCE  Sun referencing puts the power face on the Sun and the roll axis on the orbit normal across the Sun line.
    se = [0.3;0.9;0.2]; r = [7e6;0;0]; v = [0;7.5e3;0];
    q = asils.alg.guidance.guidance(4, r, v, 0, [0;0;0;1], 0, 0, 1, zeros(3,1), [0;0;0;1], [0;0;-1], [0;1;0], se, false);
    R = asils.la.dcm(q);
    s = se/norm(se); n = cross(r, v); n = n/norm(n); e = n - (n'*s)*s; e = e/norm(e);
    ang = @(a, b) atan2d(norm(cross(a, b)), a'*b);           % the angle, well conditioned near zero
    e1 = ang([0; 0; -1], R*s); e2 = ang([0; 1; 0], R*e);
    assert(e1 < 1e-6 && e2 < 1e-6, 'Sun %.2e deg, roll %.2e deg', e1, e2);
    m = sprintf('power face on the Sun %.0e deg, roll axis %.0e deg', e1, e2);
end

function m = t_sun_model()
%T_SUN_MODEL  The onboard Sun (precessed to J2000) agrees with DE440 to 0.01 deg.
    P = asils.config('fine_hold_img', 'cases/ais_img_3u.csv', struct()); O = asils.orbit.init(P);
    X = asils.orbit.context(O, 0); [r, ~] = asils.orbit.state(O, 0);
    s = X.sun_eci - r; e = acosd(asils.alg.frames.sun_model(P.jd0)'*s/norm(s));
    assert(e < 0.01, 'onboard Sun off by %.4f deg', e);
    m = sprintf('onboard Sun vs DE440 %.4f deg', e);
end

function [cr, cm, cam, W] = image_chain_(npx)
    ns = 4000; cr = zeros(ns, 3); cm = zeros(ns, 1);
    [~, cr, cm] = asils.models.starcat.star_catalogue(cr, cm);
    cam = asils.models.strender.StCamera_zero();
    cam.n = npx; cam.fov = 0.17; cam.psf_px = 1.2; cam.flux0 = 3000; cam.bg = 50; cam.read_noise = 8; cam.k_sigma = 5;
    cam.max_spots = 20; cam.id_tol = 2e-4; cam.mag_tol = 0.25; cam.fit_tol = 1e-4;
    [cam.f, cam.c] = asils.models.strender.st_focal(cam.fov, npx);
    [np, cr] = asils.models.stidentify.st_pair_count(cr, ns, cam.fov);
    [~, cr, pi_, pj, pa] = asils.models.stidentify.st_pairs(cr, ns, cam.fov, zeros(np, 1), zeros(np, 1), zeros(np, 1), zeros(np, 1), zeros(np, 1), zeros(np, 1));
    nn = npx*npx;
    W = struct('img', zeros(nn, 1), 'work', zeros(nn, 1), 'ia', zeros(nn, 1), 'ib', zeros(nn, 1), 'pi', pi_, 'pj', pj, 'pa', pa, 'np', np);
end

function m = t_st_chain()
%T_ST_CHAIN  The star tracker's chain on rendered frames (sens's st_chain): every frame solved within 60 arcsec.
    [cr, cm, cam, W] = image_chain_(1024);
    assert(W.np == 452404, 'pair table %d', W.np);
    g = asils.devices.stream(3, 'test'); E = zeros(1, 4);
    for k = 1:4
        q = asils.quat.norm(randn(4,1));
        [qm, ok, ~, ~, ~, cr, cm, W.img, W.work, W.ia, W.ib, W.pi, W.pj, W.pa, g] = asils.models.stimage.st_chain(q, eye(3), eye(3), ...
            cr, cm, 4000, cam, W.img, W.work, W.ia, W.ib, W.pi, W.pj, W.pa, true, g, zeros(3, 1));
        assert(ok, 'frame %d not solved', k);
        E(k) = asils.quat.angle(q, qm)*180/pi*3600;
    end
    assert(max(E) < 60, 'worst frame %.1f arcsec', max(E));
    m = sprintf('4/4 frames solved, worst %.1f arcsec', max(E));
end

function m = t_sun_chain()
%T_SUN_CHAIN  Quadrant Sun sensor (sens's quad_currents, quad_angles): currents -> angles within 0.5 deg over +/-30 deg.
    p = asils.models.sunquad.SunHead_zero(); p.a = 1e-3; p.h = 0.6e-3; p.noise = 0; p.min_frac = 0.05;
    g = asils.devices.stream(1, 'test'); E = [];
    for a = -30:10:30
        for b = -30:15:30
            s = [tand(a); tand(b); 1]; s = s/norm(s);
            [i, g] = asils.models.sunquad.quad_currents(s, p, g);
            [sh, ok] = asils.models.sunangles.quad_angles(i, p);
            assert(ok, 'no Sun at %g, %g', a, b); E(end+1) = acosd(min(1, s'*sh)); %#ok<AGROW>
        end
    end
    assert(max(E) < 0.5, 'worst %.3f deg', max(E));
    m = sprintf('noise-free worst %.2e deg over +/-30 deg', max(E));
end

function m = t_blob_decode()
%T_BLOB_DECODE  The engine's blob (adcs params) decodes field by field; a changed byte fails its CRC.
    P = asils.config('fine_hold_img', 'cases/ais_img_3u.csv', struct()); b = P.blob; p = P.fsw;
    assert(numel(b) == 2307 && p.dt == 0.1 && p.nr == 3 && abs(p.jd0 - P.jd0) < 1e-9 && isequal(p.rot_a0(1:3, :), eye(3)), 'fields');
    b(100) = bitxor(b(100), 1); refused = false;
    try, asils.fsw.params_decode(b); catch e, refused = ~isempty(strfind(e.message, 'CRC')); end
    assert(refused, 'a changed byte was not refused');
    m = sprintf('%d-byte blob decoded (dt %.1f s, %d rotors); a flipped bit refused', numel(b), p.dt, p.nr);
end

function m = t_mass()
%T_MASS  S12.13 (Y3): the coil weighs at least its copper (rho_cu rho_e (4a)^2 (m/A)^2 / P, CRC values 8960 kg/m^3 and 1.678e-8 ohm m,
%   side 0.9 of the box's shortest), the budget's growth is by maturity (0.30 a new design, 0.05 existing; a propellant not grown), and
%   the electronics line is a datasheet's value where a part states it, else the owner's 20 % of the line's mass (S13.16, stated by the
%   owner in session, 7 Dec 2026). Expected values are written here, not read from the code.
    b_min = 3e-5; m0 = 0.08;
    Dm = struct('case', 't', 'tau_dist', m0*0.5*b_min/2, 'B_min', b_min, 'B_mean', 4e-5, 'orbit_period_s', 5740, 'h_secular', 0, ...
                'h_detumble', 0, 'box_m', [0.34 0.10 0.10], 'req', struct('detumble', 284));
    [p, q] = asils.sizing.mtq(Dm, asils.sizing.knobs());
    for c = {p, q}
        n = c{1}.nominal;
        want = 8960*1.678e-8*(4*0.09)^2*(n.dipole_max_Am2/0.09^2)^2/n.power_at_max_W;
        assert(abs(n.mass_kg/want - 1) < 1e-9, 'the coil is its copper bound: %g against %g', n.mass_kg, want);
    end
    assert(abs(p.nominal.dipole_max_Am2 - 0.08) < 1e-12 && p.nominal.mass_kg > 0.035 && p.nominal.mass_kg < 0.037, 'about 36 g: %g', p.nominal.mass_kg);
    assert(abs(asils.models.sizemtq.mtq_coil_side([0.30 0.20 0.25]) - 0.18) < 1e-15, 'the coil side');
    assert(asils.models.sizebudget.budget_growth_allowance(0) == 0.30 && asils.models.sizebudget.budget_growth_allowance(1) == 0.05, 'the table');
    assert(abs(asils.models.sizebudget.budget_growth(1.0, 0.4, 0) - 0.18) < 1e-15, 'a propellant is not grown');
    assert(asils.models.sizebudget.budget_electronics_fraction() == 0.20, 'the owner''s fraction');
    assert(abs(asils.models.sizebudget.budget_electronics(3, NaN, 0.9) - 0.18) < 1e-15 && abs(asils.models.sizebudget.budget_electronics(3, 0.01, 0.9) - 0.03) < 1e-15, 'electronics');
    assert(abs(asils.models.sizebudget.budget_mass(1.0, 0.2, 0.2) - 1.4) < 1e-15 && abs(asils.models.sizebudget.budget_mass(1.0, 0.2, 0.05) - 1.25) < 1e-15, 'gb_0');
    [~, el] = asils.models.sizebudget.budget_growth_total([0.1; 0.2], [0.01; 0.18], 2);
    assert(abs(el - 0.19) < 1e-15, 'the lines'' electronics are summed');
    m = sprintf('coil %.1f g = its copper bound, growth 30 / 5 %%, electronics a datasheet''s else the owner''s 20 %% of the line''s mass', 1e3*p.nominal.mass_kg);
end

function m = t_sizing()
%T_SIZING  The sizing (the engine's adcs-design over the design's laws): the catalogue's lightest rotor that meets the
%   need, an authority knob raising the need, the largest fitted with its gap when none meets it, the VSCMG's rotor at
%   half momentum, the spare ring holding any one ring's momentum on its axis, a skewed ring's section.
    k = asils.sizing.knobs();
    Dm = struct('case', 't', 'h_req', 1.5e-3, 'tau_req', 5e-5, 'k_h', 2);
    p = asils.sizing.rotor(Dm, k, 'rw');
    assert(strcmp(p.part_number, 'CAT-CUBESPACE-CUBEWHEEL-CW0017') && isempty(p.sizing.gap), 'rw pick %s', p.part_number);
    Dm.h_req = 5e-3;
    p = asils.sizing.rotor(Dm, k, 'rw');
    assert(strcmp(p.part_number, 'CAT-CUBESPACE-CUBEWHEEL-CW0057'), 'rw pick at 5 mNms %s', p.part_number);
    Dm.h_req = 1.5e-3;
    k4 = asils.sizing.knobs(struct('scale', struct('rw', 4)));
    p = asils.sizing.rotor(Dm, k4, 'rw');
    assert(strcmp(p.part_number, 'CAT-ROCKET-LAB-RW-0-01'), 'rw pick with scale 4 %s', p.part_number);
    Dm.h_req = 10;
    c = asils.sizing.rotor(Dm, k, 'cmg');
    assert(ischar(c.sizing.gap), 'no cmg meets 10 N m s: the gap is said');
    v = asils.sizing.rotor(struct('case', 't', 'h_req', 1e-3, 'tau_req', 5e-5, 'k_h', 2), k, 'vscmg');
    assert(abs(v.nominal.rotor_momentum_Nms - v.nominal.h_max_Nms/2) < 1e-12 && ~isempty(strfind(v.part_number, '-VSCMG')), 'vscmg');
    Dm = struct('case', 't', 'h_req', 2e-3, 'tau_req', 6e-5, 'k_h', 2);
    r = asils.sizing.fmr(Dm, asils.sizing.knobs(struct('fmr_spare', true)), [0.34 0.10 0.10]);
    assert(numel(r) == 4, 'the spare ring');
    ax = asils.models.sizering.spare_axis();
    for i = 1:3
        assert(abs(r{4}.sizing.h_ring_Nms*ax(i) - r{i}.sizing.h_ring_Nms) < 1e-12, 'the spare holds ring %d on its axis', i);
    end
    assert(numel(asils.sizing.fmr(Dm, k, [0.34 0.10 0.10])) == 3, 'no spare unless the knob asks');
    [a, pe] = asils.models.sizering.ring_section([1; 1; 1], ax);
    s = 1/sqrt(2);
    assert(abs(a - 1.5*sqrt(3)*s*s) < 1e-9 && abs(pe - 6*s) < 1e-9, 'a cube cut normal to its diagonal: the regular hexagon');
    % S11.8: a CMG cluster is one unit carrying the whole need (Y2); a margin below the floor is refused by name (Y4)
    Dc = struct('case', 't', 'h_req', 8e-3, 'tau_req', 3e-3, 'k_h', 2);
    c = asils.sizing.rotor(Dc, k, 'cmg');
    assert(strcmp(c.part_number, 'CAT-TENSOR-TECH-ADCS400') && isempty(c.sizing.gap) && c.sizing.units == 1 && c.sizing.need_per_unit.h_Nms == 8e-3, 'a cluster is one unit');
    k5 = asils.sizing.knobs(struct('scale', struct('rw', 0.5)));
    ok = false;
    try, asils.sizing.rotor(Dm, k5, 'rw'); catch e, ok = ~isempty(strfind(e.message, 'below the floor')); end
    assert(ok, 'a scale that takes the margin below the floor is refused by name');
    assert(c.sizing.margin_achieved >= 2, 'the achieved margin is reported');
    m = sprintf('rw CW0017 / CW0057 / RL RW-0.01 (x4), cmg gap, cluster one unit, margin floor, vscmg half, spare ring %.3g N m s', r{4}.sizing.h_ring_Nms);
end

function m = t_modes_table()
%T_MODES_TABLE  Every mission mode option names a controller state the FSW has.
    T = asils.fsw.modes(); n = 0;
    for id = asils.solution.mode()
        M = asils.solution.mode(id{1});
        for i = 1:numel(M.options)
            assert(any(strcmp(T.state, M.options{i}.fsw_mode)), '%s/%s: unknown state %s', id{1}, M.options{i}.id, M.options{i}.fsw_mode);
            n = n + 1;
        end
    end
    m = sprintf('%d options over %d modes map to FSW states', n, numel(asils.solution.mode()));
end

function m = t_leap_status()
    % S12.4a (P9): the leap-second table carries its validity end (28 June 2027, MJD 61584): past it TAI - UTC says 'beyond
    % validity' (status 1) and holds the last row; every run records it (asils.orbit.frame_record).
    jd = @(y, mo, d) asils.models.timescales.cal2jd(y, mo, d, 0, 0, 0);
    [n0, s0] = asils.models.timescales.tai_minus_utc(jd(2027, 6, 27));
    [n1, s1] = asils.models.timescales.tai_minus_utc(jd(2036, 1, 1));
    assert(n0 == 37 && s0 == 0, 'inside the validity: %g s, status %d', n0, s0);
    assert(n1 == 37 && s1 == 1, 'past the expiry: %g s, status %d', n1, s1);
    T = asils.models.timescales.convert_utc(2036, 1, 1, 0, 0, 0, 0);
    assert(T.leap_status == 1, 'convert_utc carries the status');
    O.W.epoch = [2027; 6; 27; 12; 0; 0]; O.W.build = 'Gmst';
    f = asils.orbit.frame_record(O, 86400);
    assert(f.leap_status == 1 && f.eop_flag == 0 && strcmp(f.build, 'Gmst'), 'the run records the status at its end');
    m = 'tai_minus_utc: 37 s inside, 37 s with status 1 at 2036-01-01; the run record carries it';
end

function m = t_epoch_span()
    % S12.4 (E14): the twin refuses an epoch the design's data do not cover (env_epoch_span: 2025.0 to 28 June 2027), by name, as
    % the engine does, for the case's stated mission.epoch; a season shift past it is not refused (the run warns and records).
    R = asils.util.root(); f = [tempname() '.csv']; c = onCleanup(@() delete(f));
    base = fileread(fullfile(R, 'cases', 'ais_3u.csv'));
    got = {};
    for ep = {'36.5', '20', '28.0'}
        txt = regexprep(base, '(mission,mission\.epoch,[^,]*,[^,]*,)[^,]*', ['$1' ep{1}]);
        fid = fopen(f, 'w'); fwrite(fid, txt); fclose(fid);
        try
            asils.config('nadir_hold_ais', f, struct());
            error('accepted');
        catch e
            assert(~isempty(strfind(e.message, sprintf('mission.epoch = %g', str2double(ep{1}))) ) && ~isempty(strfind(e.message, 'outside env_epoch_span')), ...
                'epoch %s: %s', ep{1}, e.message);
            got{end+1} = ep{1}; %#ok<AGROW>
        end
    end
    P = asils.config('nadir_hold_ais', fullfile(R, 'cases', 'ais_3u.csv'), struct());       % 27.0: inside
    assert(P.jd0 >= P.epoch_span(1) && P.jd0 <= P.epoch_span(2), 'the shipped case is inside the span');
    P = asils.config('nadir_hold_ais', fullfile(R, 'cases', 'ais_3u.csv'), struct('set', struct('engine__epoch_days', 344.28)));
    assert(P.jd0 > P.epoch_span(2), 'a season shift past the span is not refused');
    m = sprintf('mission.epoch %s refused by name; engine.epoch_days = 344.28 (past the span) flown; 27.0 inside [%.1f, %.1f]', strjoin(got, ', '), P.epoch_span(1), P.epoch_span(2));
end

function m = t_environment_block()
    % S12.15 (ENV-beta, ENV-storm, ENV-season): a scenario's environment block (epoch in years after J2000.0, ltan in hours, f107, f107a,
    % kp, ap), read as the engine reads it (adcs-sim tests/environment.rs). The twin takes the block's values, refuses an unknown key and a
    % value outside the engine's range by name, refuses the storm of 10-11 May 2024 (outside env_epoch_span), and its run of a scenario
    % with the block flies the engine's Sun, field and density value for value.
    R = asils.util.root(); cs = fullfile(R, 'cases', 'ais_3u.csv'); ci = fullfile(R, 'cases', 'ais_img_3u.csv');
    P = asils.config('env_season_ais_mar', cs, struct());
    S = asils.scenario.load('env_season_ais_mar');
    assert(abs(P.jd0 - (2451545 + S.environment.epoch*365.25)) < 0.5/86400, 'the block''s epoch is the run''s: jd0 %.6f', P.jd0);
    assert(P.orbit.ltan_h == 6 && P.env.F107 == 130 && P.env.Kp == 2, 'a key left out keeps the case''s LTAN and the design''s activity');
    P = asils.config('env_activity_high_img', ci, struct());
    assert(isequal([P.env.F107 P.env.F107a P.env.Kp P.env.ap], [250 250 9 400]) && P.orbit.ltan_h == 10, 'the activity levels');
    P = asils.config('nadir_hold_ais', cs, struct('set', struct('environment__ltan', 10.5, 'environment__f107', 70, 'environment__kp', 4)));
    assert(P.orbit.ltan_h == 10.5 && P.env.F107 == 70 && P.env.Kp == 4, 'environment.* under set');
    P = asils.config('env_season_ais_mar', cs, struct('set', struct('engine__epoch_days', 10, 'engine__ltan_h', 7)));
    assert(abs(P.jd0 - (2451545 + S.environment.epoch*365.25) - 10) < 1/86400 && P.orbit.ltan_h == 7, 'engine.* is applied after the block');
    S0 = asils.scenario.load('nadir_hold_ais');
    bad = {'bogus', 1; 'F107', 70; 'ltan', 24; 'ltan', -0.5; 'kp', 9.5; 'kp', -0.1; 'f107', 401; 'f107a', -1; 'ap', 401};
    for i = 1:size(bad, 1)
        S1 = S0; S1.environment = struct(bad{i, 1}, bad{i, 2});
        assert_refused_(S1, cs, ['environment.' bad{i, 1}]);
    end
    S1 = S0; S1.environment = struct('kp', 9, 'f107', 400, 'ltan', 0, 'ap', 400); asils.config(S1, cs, struct());
    S1 = S0; S1.environment = struct('epoch', (2460441.25 - 2451545)/365.25);         % 10 May 2024 18:00 UTC, the storm
    assert_refused_(S1, cs, 'environment.epoch');
    % the twin's run against the engine's: the Sun, the field and the density, 10 s of two of the scenarios
    out = tempname(); mkdir(out); c = onCleanup(@() rmdir(out, 's')); worst = 0;
    for sc = {'env_season_ais_mar', 'env_activity_high_ais'}
        [rc, txt] = asils.util.shell(sprintf('%s run %s --set engine.duration_s=10 --out %s --quiet', asils.util.shellq(asils.util.engine()), sc{1}, asils.util.shellq(fullfile(out, ['eng_' sc{1}]))), {'ADCS_ROOT', R});
        assert(rc == 0, 'engine: %s', txt);
        rec = asils.run(sc{1}, cs, 'set', struct('engine__duration_s', 10), 'quiet', true);
        asils.rec.write(rec, fullfile(out, ['twin_' sc{1}]));
        A = csv_(fullfile(out, ['twin_' sc{1}], 'channels.csv')); E = csv_(fullfile(out, ['eng_' sc{1}], 'channels.csv'));
        for nm = {'B_x_T', 'B_y_T', 'B_z_T', 'sun_x', 'sun_y', 'sun_z', 'r_x_m', 'r_y_m', 'r_z_m', 'rho_kgm3', 'shadow_nu'}
            worst = max(worst, max(abs(A.(nm{1}) - E.(nm{1}))./max(abs(E.(nm{1})), 1e-12)));
        end
    end
    assert(worst < 1e-7, 'the twin''s Sun, field, position and density differ from the engine''s by %.2e relative', worst);
    m = sprintf('block read and refused as the engine does (unknown key, 7 ranges, 10 May 2024 by name); twin = engine on 2 scenarios to %.1e', worst);
end

function assert_refused_(S, casefile, says)
    try
        asils.config(S, casefile, struct());
    catch e
        assert(~isempty(strfind(e.message, says)), 'refused, but not by name %s: %s', says, e.message);
        return
    end
    error('accepted: %s', says);
end

function m = t_field_interp()
    % S12.7a (E8; env_field_interpolation): the truth field between two refreshes (1 s) is linear in J2000 between the refresh before and
    % the next, no longer held: at t = k + 0.9 s it is the field computed there; held, it would be the field at k, about 0.19 deg off.
    set = struct('engine__duration_s', 12, 'time__dt_s', 0.1, 'time__record_dt_s', 0.1);
    P = asils.config('fine_hold_img', 'cases/ais_img_3u.csv', struct('set', set));
    assert(P.env.field_interp && P.env.dt_s == 1 && P.sim.dt == 0.1, 'env_field_interpolation states 1; refresh 1 s, dt 0.1 s');
    rec = asils.run('fine_hold_img', 'cases/ais_img_3u.csv', 'set', set, 'quiet', true);
    O = asils.orbit.init(P); gh = asils.models.frames.igrf_gh(asils.models.caltime.decimal_year(P.jd0));
    err = struct('gc', asils.models.fielderror.crust_draw(P.env.crust_rms_nt, P.orbit.alt_km, asils.devices.stream(P.seed, 'field_error')), 'dst', P.env.dst_nt);
    ang = @(a, b) atan2(norm(cross(a, b)), dot(a, b))*180/pi;
    worst = 0; held = 0; b_k = [];
    for j = 1:numel(rec.t)
        t = rec.t(j);
        [r, v, O] = asils.orbit.state(O, t);
        E = asils.orbit.env(O, t, P.jd0, r, v, gh, P.env.igrf_nmax, err); want = E.b_eci;
        if abs(t - round(t)) < 1e-6, b_k = want; end
        if abs((t - floor(t)) - 0.9) > 1e-6, continue, end
        got = asils.la.dcm(rec.q(:, j)).' * rec.B(:, j);
        worst = max(worst, ang(got, want));
        held = max(held, ang(b_k, want));                 % what the held field (the refresh at k) would be
    end
    assert(worst < 0.005, 'the field at k + 0.9 s is %.5f deg from the field there', worst);
    assert(held > 0.15 && held < 0.25, 'held it would be %.4f deg off at k + 0.9 s (about 0.19)', held);
    m = sprintf('B at k + 0.9 s against the field there: %.1e deg; held it would be %.3f deg off', worst, held);
end

function m = t_field_error()
    % S12.7b (E5; env_field_error): the truth field's error, the crust drawn from the run's seed and the ring current's Dst. The draw and
    % the crust's field equal the independent Python reference (tests/data/field_error_reference.txt, the standard library alone); two
    % seeds draw different crusts; and the twin's run flies the same field as the engine's value for value, at the quiet Dst and at -200 nT.
    L = strsplit(strtrim(fileread(fullfile(asils.util.root(), '..', 'tests', 'data', 'field_error_reference.txt'))), sprintf('\n'));
    L = L(cellfun(@(l) ~isempty(l) && l(1) ~= '#', L));
    nd = 0; worst = 0; worst_nt = 0; gc1 = [];
    for i = 1:numel(L)
        w = strsplit(strtrim(L{i}), ' ');
        if strcmp(w{1}, 'draw')
            seed = str2double(w{2}); rms = str2double(w{3}); alt = str2double(w{4});
            ref = sscanf(L{i + 1}, '%f');
            gc = asils.models.fielderror.crust_draw(rms, alt, asils.devices.stream(seed, 'field_error'));
            assert(numel(gc) == numel(ref) && numel(ref) == str2double(w{5}), 'the draw has %d coefficients', numel(ref));
            worst = max(worst, max(abs(gc(:) - ref(:))./max(abs(ref(:)), 1e-3)));
            if seed == 1, gc1 = gc; end
            nd = nd + 1;
        elseif strcmp(w{1}, 'point')
            v = cellfun(@str2double, w(2:end));
            got = asils.models.fielderror.crust_ned(gc1, v(2)*pi/180, v(3)*pi/180, v(4));
            worst_nt = max(worst_nt, norm(got(:) - v(5:7).'));
        end
    end
    assert(nd == 3 && worst < 1e-12, 'the draw against the Python reference: %d draws, worst relative difference %.2e', nd, worst);
    assert(worst_nt < 1e-4, 'the crust''s field against the Python reference: %.2e nT', worst_nt);
    a = asils.models.fielderror.crust_draw(30, 550, asils.devices.stream(1, 'field_error'));
    b = asils.models.fielderror.crust_draw(30, 550, asils.devices.stream(2, 'field_error'));
    assert(isequal(a, gc1) && ~isequal(a, b) && norm(a - b) > 1, 'one seed one crust, two seeds two crusts');
    R = asils.util.root(); out = tempname(); mkdir(out); c = onCleanup(@() rmdir(out, 's'));
    dB = zeros(1, 2); mx = 0;
    for k = 1:2
        dst = [-10, -200]; opt = '';
        if k == 2, opt = '--set engine.dst_nt=-200'; end
        [rc, txt] = asils.util.shell(sprintf('%s run fine_hold_img --set engine.duration_s=10 %s --out %s --quiet', asils.util.shellq(asils.util.engine()), opt, asils.util.shellq(fullfile(out, sprintf('eng%d', k)))), {'ADCS_ROOT', R});
        assert(rc == 0, 'engine: %s', txt);
        set = struct('engine__duration_s', 10); if k == 2, set.engine__dst_nt = -200; end
        rec = asils.run('fine_hold_img', 'cases/ais_img_3u.csv', 'set', set, 'quiet', true);
        asils.rec.write(rec, fullfile(out, sprintf('twin%d', k)));
        A = csv_(fullfile(out, sprintf('twin%d', k), 'channels.csv')); E = csv_(fullfile(out, sprintf('eng%d', k), 'channels.csv'));
        for nm = {'B_x_T', 'B_y_T', 'B_z_T'}
            a_ = A.(nm{1}); e_ = E.(nm{1});
            mx = max(mx, max(abs(a_ - e_)./max(abs(e_), 1e-12)));
        end
        dB(k) = norm([E.B_x_T(end); E.B_y_T(end); E.B_z_T(end)]);
        if k == 1, B1 = [E.B_x_T, E.B_y_T, E.B_z_T]; else, B2 = [E.B_x_T, E.B_y_T, E.B_z_T]; end
    end
    assert(mx < 1e-7, 'the twin''s field differs from the engine''s by %.2e relative', mx);
    storm = max(sqrt(sum((B2 - B1).^2, 2)))*1e9;
    assert(storm > 150 && storm < 250, 'Dst -200 nT against -10 nT moves the field by %.0f nT (about 190)', storm);
    m = sprintf('draw = the Python reference to %.1e, the crust''s field to %.1e nT; twin = engine in B to %.1e (Dst -10 and -200; the storm moves B by %.0f nT)', worst, worst_nt, mx, storm);
end

function m = t_sw_source()
    % S12.9a (P1, T6/E9): env_sw_source chooses where the loop's density takes its indices from: the manual values (the default),
    % the dated CelesTrak SW-All table (env's dated_sw) or JB2008's SET indices. The twin's force model takes each as the engine's
    % does (the same generated relations): the density of asils.orbit.accel at the state of the engine's fixture
    % (adcs-pop tests/data/sw_source_density.txt, written by tests/space_weather_loop.rs) equals the engine's. A full twin run cannot
    % be dated: its DE440 slice (1 Dec 2026 to 1 Feb 2028) is past the dated table (to 20 Jul 2025) and JB2008's indices
    % (to 17 May 2026), so the force is what is held, on a world with drag and gravity only. A dated epoch past the table's
    % last observed day is refused by name, here and by the engine's `adcs params`.
    R = asils.util.root();
    L = strsplit(fileread(fullfile(R, '..', 'engine', 'crates', 'adcs-pop', 'tests', 'data', 'sw_source_density.txt')), char(10));
    P = asils.config('fine_hold_img', fullfile(R, 'cases', 'ais_img_3u.csv'), struct());
    cr = asils.models.forcemodel.sils_cr(P.sc.refl);
    worst = 0; n = 0; rho = zeros(1, 6);
    for i = 1:numel(L)
        if isempty(strtrim(L{i})) || L{i}(1) == '#', continue, end
        f = strtrim(strsplit(L{i}, '|'));
        vec = @(s) sscanf(strrep(strrep(s, '[', ''), ']', ''), '%f,').';
        env = P.env; env.sw_source = str2double(f{2}); env.frame_build = 0;
        W.fs = asils.models.forcemodel.sils_forces(cr); W.fs.tb_on = false; W.fs.srp_on = false;
        W.epoch = reshape(vec(f{3}), 6, 1);
        W.sc = struct('mass', P.sc.mass_kg, 'aref', P.sc.aref_m2, 'cd', P.sc.cd, 'cr', cr, 'R_bi', eye(3));
        W = asils.orbit.world(W, env);
        [~, ~, ~, got] = asils.orbit.accel(W, 0, vec(f{4}).', vec(f{5}).');
        want = str2double(f{6});
        worst = max(worst, abs(got/want - 1)); n = n + 1; rho(n) = got;
    end
    assert(n == 6 && worst < 1e-9, 'the twin''s density differs from the engine''s by %.2e relative over %d cases', worst, n);
    assert(rho(2)/rho(1) > 1.5 && rho(3)/rho(2) > 3, 'the dated density is the manual one, or the storm is not the storm''s');
    env = P.env; env.sw_source = 1; env.frame_build = 0;
    W.fs = asils.models.forcemodel.sils_forces(cr); W.fs.tb_on = false; W.fs.srp_on = false;
    W.epoch = [2025; 7; 21; 0; 0; 0]; W.sc = struct('mass', P.sc.mass_kg, 'aref', P.sc.aref_m2, 'cd', P.sc.cd, 'cr', cr, 'R_bi', eye(3));
    W = asils.orbit.world(W, env);
    refused = false;
    try
        asils.orbit.accel(W, 0, [6.9e6; 1.2e6; 0.8e6], [-1100; 7300; 1400]);
    catch err
        refused = ~isempty(strfind(err.message, 'dated_past_observed_end'));
    end
    assert(refused, 'a dated epoch past SW-All''s last observed day is refused by name');
    assert(P.env.sw_source == 0, 'env_sw_source states 0 (manual)');
    m = sprintf('dated and JB2008 densities = the engine''s to %.1e over %d states (dated/manual %.2f; storm/quiet %.2f)', worst, n, rho(2)/rho(1), rho(3)/rho(2));
end

function m = t_facet_drag()
    % P10 (S12.10c; DR-env-007, unsigned): the precision orbit's drag is the cannonball on the area the box's facets present to the
    % relative flow, with the case's Cd: a 3U of 0.34 x 0.1 x 0.1 m presents 0.01 m^2 along X and 0.034 m^2 along Z, so the orbit's drag
    % is 3.4 times greater along Z (the engine's adcs-pop tests/facet_drag.rs again, in the twin). The expected value is the closed form
    % 1/2 Cd A rho |v_r|^2 / m (Montenbruck and Gill, eq. 3.97) with the density and flow the call used.
    P = asils.config('fine_hold_img', fullfile(asils.util.root(), 'cases', 'ais_3u.csv'), struct());
    P.env.frame_build = 0; P.env.wind_scale = 0;
    O = asils.orbit.init(P); W = O.W;
    [W.fs.tb_on, W.fs.srp_on] = deal(false);
    assert(abs(P.sc.box_m(1) - 0.34) < 1e-12 && abs(P.sc.box_m(2) - 0.1) < 1e-12, 'the 3U box');
    r = O.y0(1:3); v = O.y0(4:6);
    vr = v - cross(W.omega_eci, r);                 % the flow the drag sees (no wind set)
    u = vr/norm(vr);
    t = cross(u, [0; 0; 1]); t = t/norm(t); n = cross(u, t);
    W.sc.R_bi = [u, t, n];                          % +x along the flow
    [adx, rho] = drag_only_(W, r, v);
    W.sc.R_bi = [t, n, u];                          % +z along the flow
    adz = drag_only_(W, r, v);
    ratio = norm(adz)/norm(adx);
    assert(abs(ratio - 3.4) < 1e-5, 'Z-ram / X-ram drag = %.9f, not 3.4', ratio);
    want = 0.5*P.sc.cd*0.01/P.sc.mass_kg*rho*norm(vr)^2;
    worst = abs(norm(adx)/want - 1);
    assert(worst < 1e-5, 'X-ram drag %.6e, closed form %.6e', norm(adx), want);
    m = sprintf('Z-ram / X-ram = %.9f (3.4); X-ram drag within %.1e of the closed form', ratio, worst);
end

function [a, rho] = drag_only_(W, r, v)
    Wg = W; Wg.fs.drag_on = false;
    [a1, ~, ~, rho] = asils.orbit.accel(W, 0, r, v);
    a = a1 - asils.orbit.accel(Wg, 0, r, v);
end

function m = t_wind()
    % E15 (S12.10c; DR-env-008, unsigned): the thermospheric wind of env_wind_model: horizontal, 30 + 70 sin^2(lat) + 15 Kp m/s (the
    % developer's, unsourced; restated here by hand), 0.8 of it equatorward and 0.6 eastward, in the relative velocity of the drag
    % and of the torques. At 550 km, 70 deg, Kp 6 the relative velocity leaves co-rotation by at least 50 m/s (adcs-pop tests/wind.rs).
    P = asils.config('fine_hold_img', fullfile(asils.util.root(), 'cases', 'ais_3u.csv'), struct());
    assert(P.env.wind_scale == 1, 'env_wind_scale_default is 1');
    O = asils.orbit.init(P);
    a = 6378137; f = 1/298.257223563; e2 = f*(2 - f);
    worst = 0;
    for lat_kp_scale = [70 6 1; -55 3 1; 10 0 1; 70 6 0.5]'
        lat = lat_kp_scale(1); kp = lat_kp_scale(2); sc = lat_kp_scale(3);
        W = O.W; W.wind_scale = sc; W.wind_kp = kp;
        C = asils.orbit.eci2ecef(W, W.epoch);
        p_ = lat*pi/180; l_ = 30*pi/180; N = a/sqrt(1 - e2*sin(p_)^2); h = 550e3;
        re = [(N + h)*cos(p_)*cos(l_); (N + h)*cos(p_)*sin(l_); (N*(1 - e2) + h)*sin(p_)];
        r = C'*re;
        w = asils.orbit.wind(W, C, r);
        we = C*w;
        east = [-sin(l_); cos(l_); 0]; north = [-sin(p_)*cos(l_); -sin(p_)*sin(l_); cos(p_)]; up = [cos(p_)*cos(l_); cos(p_)*sin(l_); sin(p_)];
        w0 = sc*(30 + 70*sin(p_)^2 + 15*kp); toward = -sign(lat);
        err = max(abs([dot(we, up), dot(we, east) - 0.6*w0, dot(we, north) - toward*0.8*w0]));
        worst = max(worst, err);
        assert(err < 1e-9, 'the wind at %g deg, Kp %g, scale %g is off by %.2e', lat, kp, sc, err);
        if lat == 70 && kp == 6 && sc == 1, assert(norm(w) >= 50 && abs(norm(w) - w0) < 1e-9, 'at 70 deg, Kp 6: %g m/s', norm(w)); end
    end
    W = O.W; W.wind_scale = 0; assert(all(asils.orbit.wind(W, eye(3), [7e6; 0; 0]) == 0), 'scale 0 is no wind');
    % a campaign draws the wind's scale (the dispersion kind wind_scale), inside its bounds and as the run's word
    C = struct('seed', 5, 'dispersions', {{struct('kind', 'wind_scale', 'lo', 0.5, 'hi', 1.5)}});
    for k = 1:10
        [set_, d] = asils.campaign.draw(C, P, k);
        assert(d.wind_scale >= 0.5 && d.wind_scale <= 1.5 && set_.engine__wind_scale == d.wind_scale, 'the wind scale draw');
    end
    P1 = asils.config('fine_hold_img', fullfile(asils.util.root(), 'cases', 'ais_3u.csv'), struct('set', struct('engine__wind_scale', 0.25)));
    assert(P1.env.wind_scale == 0.25, 'engine.wind_scale reaches the truth');
    m = sprintf('horizontal, 0.6 east / 0.8 equatorward of 30 + 70 sin^2 + 15 Kp m/s to %.1e; 182 m/s at 70 deg, Kp 6', worst);
end

function m = t_orbit_vs_pop()
    % The in-loop precision orbit (env's generated models, asils.orbit.accel) against the vendored POP, its referent, on the Earth
    % frame the design states (build A with the snapshot's EOP, S12.4):
    % the force model at the run's states (to the last bits: POP takes the Sun's distance by norm, the design by the
    % square root of the dot product), and RK4 + Hermite against POP's own batch propagator (rk78).
    pop_path_();
    P = asils.config('nadir_hold_ais', fullfile(asils.util.root(), 'cases', 'ais_3u.csv'), struct());
    P.sim.duration_s = 600;
    O = nofacets_(asils.orbit.init(P));
    assert(strcmp(O.W.build, 'A') && P.env.frame_build == 1, 'the twin flies the Earth frame the design states (env_earth_frame_build 1: build A)');
    cfg = pop_cfg_(P, O.y0);
    evalc('W = op.buildWorld(cfg);');
    da = 0;
    for tt = [0 7 300 555 600]
        [r, v, O] = asils.orbit.state(O, tt);
        a1 = asils.orbit.accel(O.W, tt, r, v); a2 = op.accel(tt, r, v, W);
        da = max(da, norm(a1 - a2)/norm(a2));
    end
    assert(da < 1e-14, 'the generated force model vs POP''s op.accel: %.2e relative', da);
    O = nofacets_(asils.orbit.init(P));
    cfg.tspan = 600; cfg.output = struct('times', [0; 300; 555; 600]);
    cfg.integrator = struct('method', 'rk78', 'rtol', 1e-12, 'atol', 1e-12);
    evalc('sol = op.propagate(cfg);');
    e = 0;
    for tt = [300 555 600]
        [r, ~, O] = asils.orbit.state(O, tt);
        rp = sol.stateAt(tt); e = max(e, norm(r - rp(1:3)));
    end
    assert(e < 1.0, 'in-loop vs POP rk78 differ by %.3f m', e);
    m = sprintf('force model vs POP %.1e relative; in-loop orbit vs POP op.propagate rk78: max %.3f m over 600 s', da, e);
end

function O = nofacets_(O)   % the world without the facets and the wind
    % The vendored POP, the referent, has no projected-area drag (S12.10c, P10: the cannonball on the area the facets present): its
    % cannonball is the reference area. The comparison holds what the two share, the force set on the reference area (a spacecraft with
    % no facets, which the design's `projected` takes as the reference area), so the facets are taken off the world and the two nodes
    % the start computed are made again; the facets' drag is held by t_facet_drag. Nor has POP the wind (S12.10c, E15, env_wind_model:
    % the truth's), so the world's wind scale is 0 (held by t_wind).
    O.W.sc = rmfield(O.W.sc, 'facets'); O.W.wind_scale = 0;
    [O.a0, O.x0] = asils.orbit.node(0, O.y0, O.W);
    O = asils.orbit.advance(O);
end

function pop_path_()
    % the vendored POP on the path: the referent only (the twin's runs do not call it)
    if exist('ephemInputs', 'file') == 2, return, end
    addpath(fullfile(asils.util.root(), 'pop'));
    evalc('setup_paths();');
end

function cfg = pop_cfg_(P, y0)
    % the run's force set and start in POP's words (op.buildWorld's config), as the twin flew POP until S7.19b
    cr = asils.models.forcemodel.sils_cr(P.sc.refl);
    fs = asils.models.forcemodel.sils_forces(cr);
    cfg = config.defaultConfig();
    cfg.epoch = P.epoch_utc;
    cfg.spacecraft = struct('mass', P.sc.mass_kg, 'Aref', P.sc.aref_m2, 'Cd', P.sc.cd, 'Cr', cr, 'R_bi', eye(3));
    % the field the run flies (EGM2008 to degree and order 20, S12.8): read by POP's own grav.loadGFC from the committed ICGEM truncation
    cfg.gravityField = struct('field', fullfile(asils.util.root(), '..', 'engine', 'crates', 'adcs-pop', 'data', 'gravity_tides', 'EGM2008_n20.gfc'), 'degree', fs.grav_degree);
    gm = {'twobody', 'zonal', 'sphharm'}; tb = {'battin', 'direct', 'tidal', 'legendre'};
    at = {'exponential', 'nrlmsise', 'jb2008', 'dtm2020', 'dtm2020_research'}; ec = {'cylindrical', 'conical', 'fine'};
    dm = {'cannonball', 'panel', 'cannonball'}; sm = {'cannonball', 'boxwing'};      % the design's 'projected' (2) is POP's cannonball with no facets
    cfg.forces.gravity   = struct('on', true, 'model', gm{fs.grav_model + 1}, 'degree', fs.grav_degree, 'order', fs.grav_order);
    cfg.forces.thirdbody = struct('on', fs.tb_on, 'model', tb{fs.tb_model + 1});
    cfg.forces.drag      = struct('on', fs.drag_on, 'model', dm{fs.drag_model + 1}, 'atmos', at{fs.drag_atmos + 1}, 'corotate', fs.drag_corotate);
    cfg.forces.srp       = struct('on', fs.srp_on, 'model', sm{fs.srp_model + 1}, 'eclipse', ec{fs.srp_eclipse + 1}, 'Cr', fs.srp_cr);
    cfg.spaceweather.manual = struct('F107', P.env.F107, 'F107a', P.env.F107a, 'Kp', P.env.Kp, 'ap', P.env.ap);
    % the run's Earth frame (env_earth_frame_build): POP's own build A over the committed IERS files the design's snapshot was read
    % from (finals2000A.all and Leap_Second.dat), or its gmst build
    if P.env.frame_build == 1
        cfg.frame = struct('build', 'A', 'dUT1', 0.0, 'data_dir', fullfile(asils.util.root(), '..', 'engine', 'crates', 'adcs-pop', 'data', 'time_frames'));
    else
        cfg.frame = struct('build', 'gmst', 'dUT1', 0.0, 'data_dir', '');
    end
    cfg.r0 = y0(1:3); cfg.v0 = y0(4:6); cfg.tspan = P.sim.duration_s;
end

function m = t_short_runs()
    r1 = asils.run('nadir_hold_ais', 'cases/ais_3u.csv', 'set', struct('engine__duration_s', 20), 'quiet', true);
    r2 = asils.run('fine_hold_img', 'cases/ais_img_3u.csv', 'set', struct('engine__duration_s', 10), 'quiet', true);
    assert(all(isfinite(r1.q(:))) && all(isfinite(r2.q(:))), 'non-finite state');
    m = sprintf('runs: AIS 20 s in %.1f s wall, IMG 10 s in %.1f s wall', r1.wall_s, r2.wall_s);
end

function m = t_campaign_draw()
    % a Monte Carlo run is the same run wherever it is drawn, inside its bounds; an edge run puts one dispersion at a
    % bound and leaves the rest nominal; the draws are the engine's words
    C = asils.util.readjson(fullfile(asils.util.root(), 'data', 'campaigns', 'mc_nadir_ais.json'));
    f = intersect({'case', 'xCase', 'x_case', 'case_'}, fieldnames(C));
    P0 = asils.config(C.scenario, fullfile('cases', [C.(f{1}) '.csv']), struct('seed', 1));
    [a, da] = asils.campaign.draw(C, P0, 3); [b, db] = asils.campaign.draw(C, P0, 3); [~, dc] = asils.campaign.draw(C, P0, 4);
    assert(isequal(a, b) && isequal(da, db), 'the same run draws the same values');
    assert(~isequal(da, dc), 'another run draws other values');
    [sc, eng] = asils.util.overrides(a);
    assert(any(strcmp(eng(:, 1), 'engine.f107')) && any(strcmp(sc(:, 1), 'initial.arg_lat_deg')), 'the engine''s words');
    for k = 1:40
        [~, d] = asils.campaign.draw(C, P0, k);
        if isfield(d, 'F107'), assert(d.F107 >= 70 && d.F107 <= 220, 'solar flux inside its bounds'); end
    end
    E = asils.util.readjson(fullfile(asils.util.root(), 'data', 'campaigns', 'edge_nadir_ais.json'));
    ds = E.dispersions; if ~iscell(ds), ds = num2cell(ds); end
    j = find(cellfun(@(s) strcmp(s.kind, 'solar_flux'), ds), 1);
    [~, lo] = asils.campaign.draw(E, P0, 2*j - 1); [~, hi] = asils.campaign.draw(E, P0, 2*j);
    assert(lo.F107 == ds{j}.lo && hi.F107 == ds{j}.hi, 'edge runs %d and %d put the solar flux at its bounds', 2*j - 1, 2*j);
    P1 = asils.config(C.scenario, fullfile('cases', [C.(f{1}) '.csv']), struct('seed', 1, 'set', a));
    assert(P1.env.F107 == da.F107 && norm(P1.sc.m_res) > 0, 'the draws reach the truth');
    m = sprintf('mc draws reproducible, engine words, in bounds over 40 runs; edge runs %d/%d at the flux bounds', 2*j - 1, 2*j);
end

function m = t_metrics_evaluate()
    % the statistics and the verdict on a known channel: APE rising 0..10 deg over the window
    rec = asils.run('nadir_hold_ais', 'cases/ais_3u.csv', 'set', struct('engine__duration_s', 20), 'quiet', true);
    n = numel(rec.t); rec.ape_3ax = linspace(0, 10, n);
    req = rec.P.case.v.req_ape;
    mk = @(stat) struct('id', 'a', 'kind', 'ape', 'window', 'all', 'statistic', stat, 'requirement', 'req.ape');
    rec.P.scenario.metrics = {mk('max'), mk('mean'), mk('rms')};
    M = asils.metrics.evaluate(rec);
    assert(abs(M(1).value - 10) < 1e-12, 'max is the largest sample');
    assert(abs(M(2).value - 5) < 1e-9, 'mean of a uniform ramp is its middle');
    assert(abs(M(3).value - sqrt(mean(rec.ape_3ax.^2))) < 1e-12, 'rms');
    assert(M(1).req == req && M(1).pass == double(10 <= req), 'the verdict is value <= requirement');
    % S13.17: the body's rate (the rate channel's largest sample, deg/s) against req.wmax; the momentum hold time [h] of a
    % coils-only run is no value (nothing is stored), judged not met
    rec.rate = linspace(0, 3, n);
    rec.P.scenario.metrics = {struct('id', 'w', 'kind', 'body_rate', 'window', 'all', 'statistic', 'max', 'requirement', 'req.wmax'), ...
                              struct('id', 'd', 'kind', 'momentum_hold_time', 'window', 'all', 'requirement', 'req.dump', 'sense', 'min')};
    M2 = asils.metrics.evaluate(rec);
    assert(abs(M2(1).value - 3) < 1e-12 && strcmp(M2(1).unit, 'deg/s') && M2(1).pass == double(3 <= rec.P.case.v.req_wmax), 'body_rate');
    assert(isnan(M2(2).value) && strcmp(M2(2).unit, 'h') && M2(2).pass == 0, 'momentum_hold_time with no rotor');
    m = sprintf('max/mean/rms on a 0..10 deg ramp, verdict against req.ape = %g; body_rate, momentum_hold_time', req);
end

function m = t_flex_plant()
% one flexible mode: momentum and energy kept, the free-free frequency Omega/sqrt(1 - p)
    p = 0.3; f = 0.5; I = diag([0.02 0.03 0.05]);
    fl = struct('on', true, 'delta', [0; 0; sqrt(p*0.05)], 'omega', 2*pi*f, 'zeta', 0);
    geo = asils.models.rotors.rotor_geometry(zeros(8, 3), zeros(4, 3), zeros(8, 1), 0, 0);
    B = asils.plant.body(I, geo, fl);
    x = state_([0; 0; 0; 1], [0.01; -0.02; 0]); x.eta = 0.01;
    dl = fl.delta;
    Hi = @(x) asils.la.dcm(x.q)'*(I*x.w + dl*x.etad);
    E = @(x) 0.5*x.w'*I*x.w + x.w'*dl*x.etad + 0.5*x.etad^2 + 0.5*fl.omega^2*x.eta^2;
    H0 = Hi(x); E0 = E(x); dt = 0.01; t = []; last = x.eta;
    for k = 1:20000
        x = asils.plant.step(x, dt, B, zeros(3,1), zeros(8,1), zeros(4,1));
        if last > 0 && x.eta <= 0, t(end+1) = k*dt; end %#ok<AGROW>
        last = x.eta;
    end
    assert(norm(Hi(x) - H0) < 1e-8*(1 + norm(H0)), 'inertial momentum %g -> %g', norm(H0), norm(Hi(x)));
    assert(abs(E(x) - E0) < 1e-8*(1 + abs(E0)), 'energy %g -> %g', E0, E(x));
    T = (t(end) - t(1))/(numel(t) - 1); want = sqrt(1 - p)/f;
    assert(abs(T - want) < 0.01*want, 'period %.4f s vs %.4f s', T, want);
    m = sprintf('momentum and energy kept; period %.3f s (free-free %.3f s)', T, want);
end

function m = t_solution_scenario()
    % every option of a mission mode builds a scenario the engine's schema accepts
    n = 0;
    C = asils.case.read(fullfile(asils.util.root(), 'cases', 'ais_3u.csv'));
    for mode = {'detumble', 'nadir_pointing'}
        M = asils.solution.mode(mode{1});
        for i = 1:numel(M.options)
            S = asils.solution.scenario('ais_3u', mode{1}, M.options{i}.id);
            asils.scenario.check(S, C);
            n = n + 1;
        end
    end
    m = sprintf('%d mode options build schema-valid scenarios', n);
end

function m = t_coil_lag()
%T_COIL_LAG  A coil's dipole lags its command by tau (act's coil_lag: 63.2 % at one tau, its mean 1/e of it).
    [e, avg] = asils.models.coillag.coil_lag(0, 0.2, 0.01, 0.01);
    assert(abs(e - 0.2*(1 - exp(-1))) < 1e-15 && abs(avg - 0.2*exp(-1)) < 1e-15, 'end %.6f, mean %.6f', e, avg);
    [e2, ~] = asils.models.coillag.coil_lag(e, 0.2, 0.01, 0.01);
    assert(abs(e2 - 0.2*(1 - exp(-2))) < 1e-15, 'second step %.6f', e2);
    m = sprintf('%.1f %% at one tau, mean 1/e', 100*(1 - exp(-1)));
end

function m = t_wheel_motor()
%T_WHEEL_MOTOR  The wheel torque follows its back-EMF line T_s (1 - |w|/w_nl) above the knee (act's motor_line) and
%   stops at the speed limit (speed_limited).
    ts = 4e-3*5/12; wn = 1250;
    hd = @(cmd, w) asils.models.wheelspeed.speed_limited(asils.models.wheelmotor.motor_line(cmd, w, ts, wn), w, 600);
    assert(abs(hd(1e-3, 300) - 1e-3) < 1e-15, 'below the knee');
    for w = [520 580 -550]
        want = ts*(1 - abs(w)/wn)*sign(w);
        assert(abs(hd(1e-3*sign(w), w) - want) < 1e-15, 'w %g: %.6e vs %.6e', w, hd(1e-3*sign(w), w), want);
    end
    assert(abs(hd(-1e-3, 580) + 1e-3) < 1e-15, 'braking');
    assert(hd(1e-3, 600) == 0 && abs(hd(-1e-3, 600) + 1e-3) < 1e-15, 'speed limit');
    m = sprintf('on the line at 580 rad/s: %.3f mN m (stall %.3f, no-load 1250 rad/s)', 1e3*hd(1e-3, 580), 1e3*ts);
end

function [u, d, ht, hq] = tracker_(blind)
    d = asils.models.sttracker.StDesc_zero();
    d.nh = 1; d.bs(1, :) = [0 0 1]; d.noise_cross = 1e-4; d.noise_roll = 1e-3; d.max_rate = 1; d.sun_excl = 0.5;
    d.earth_excl = 0.3; d.fov = 0.17; d.model = 0; d.moon_excl = 0.26; d.blind_s = blind; d.noise_rate_ref = 0.01;
    [u, ~] = asils.models.sttracker.st_new(d, asils.devices.stream(1, 'disp'), asils.devices.stream(1, 'st'));
    ht = zeros(64, 1); hq = zeros(64, 4);
end

function [ok, u, ht, hq, hn] = see_(u, d, ht, hq, hn, t, sun, moon)
    q = [0;0;0;1];
    [hn, ht, hq] = asils.models.sttracker.st_history(ht, hq, hn, t, q);
    [okv, ~, ~, ~, ~, u, ht, hq] = asils.models.sttracker.st_sample(u, d, ht, hq, hn, zeros(4000, 3), zeros(4000, 1), q, t, ...
        zeros(3,1), sun, moon, [0;0;-1], 1, zeros(3, 1));
    ok = okv(1);
end

function m = t_st_moon_blind()
%T_ST_MOON_BLIND  No attitude inside the Moon's exclusion cone; blind for blind_s after the Moon leaves it.
    [u, d, ht, hq] = tracker_(5); hn = 0; sun = [1;0;0];
    mo = @(deg) [sind(deg); 0; cosd(deg)];
    [v, u, ht, hq, hn] = see_(u, d, ht, hq, hn, 0, sun, mo(40)); assert(v, 'clear sky');
    [v, u, ht, hq, hn] = see_(u, d, ht, hq, hn, 1, sun, mo(14)); assert(~v, 'Moon in the cone');
    [v, u, ht, hq, hn] = see_(u, d, ht, hq, hn, 1.2, sun, mo(16)); assert(~v, 'still blind');
    [v, u, ht, hq, hn] = see_(u, d, ht, hq, hn, 5.9, sun, mo(20)); assert(~v, 'blind until 6 s');
    v = see_(u, d, ht, hq, hn, 6.0, sun, mo(20)); assert(v, 'recovered at 6 s');
    m = 'Moon cone 15 deg refused; recovered 5 s after';
end

function m = t_gps_latency()
%T_GPS_LATENCY  A fix holds the truth of latency_s ago, linear between ticks (sens's gps_history, gps_delayed).
    L = 0.25; ht = zeros(256, 1); hr = zeros(256, 3); hv = hr; hn = 0;
    rf = @(t) [7e6 + 100*t; -3*t; 2*t]; vf = @(t) [100; -3; 2 + t];
    for k = 0:30, t = k*0.1; [hn, ht, hr, hv] = asils.models.gnss.gps_history(ht, hr, hv, hn, L, t, rf(t), vf(t)); end
    [te, r, v] = asils.models.gnss.gps_delayed(ht, hr, hv, hn, L, 3.0);
    assert(abs(te - 2.75) < 1e-12 && norm(r - rf(2.75)) < 1e-6 && norm(v - vf(2.75)) < 1e-12, 'delayed state');
    r3 = rf(3.0); lagm = r3(1) - r(1);
    assert(abs(lagm - 25) < 1e-6, 'along-track lag %.3f m', lagm);
    m = sprintf('the fix at 3 s is the state of 2.75 s: %.1f m behind at 100 m/s', lagm);
end

function m = t_earth_radiation()
%T_EARTH_RADIATION  Albedo and Earth infrared pressures in closed form (env's albedo_pressure, earth_ir_pressure): Knocke,
%   Ries and Tapley (1988)'s zonal albedo and emissivity under the satellite (S12.10a, E13). Over the equator the seasonal
%   term vanishes and P2 = -1/2: albedo 0.34 - 0.29/2 = 0.195, emissivity 0.68 + 0.18/2 = 0.77, the emitted flux e S/4.
    rn = 6378137 + 500e3; vf = (6378137/rn)^2; jd = 2461406.5;
    pa = asils.models.albedo.albedo_pressure([rn;0;0], [1.5e11;0;0], 4.56e-6, jd);
    pi_ = asils.models.earthir.earth_ir_pressure([rn;0;0], 4.56e-6, jd);
    assert(abs(pa - 0.195*4.56e-6*vf) < 1e-20 && abs(pi_ - 0.77*4.56e-6/4*vf) < 1e-20, 'pressures');
    assert(asils.models.albedo.albedo_pressure([rn;0;0], [-1.5e11;0;0], 4.56e-6, jd) == 0, 'night side');
    G = facets_([0.1 0.1 0.34], [0; 0.01; 0]);
    te = asils.env.earth_light([0;0;0;1], [rn;0;0], [-1.5e11;0;0], 4.56e-6, jd, G, 0);
    p = asils.env.torques([0;0;0;1], [rn;0;0], [1;0;0], [0;0;0], [-1.5e11;0;0], 0, 4.56e-6, 0, eye(3), G, [0;0;0], 3.986e14, [0 0 1 0], te);
    F = pi_*0.1*0.34*(1 + 0.3 + 2*0.3/3);
    assert(abs(p(3,3) - 0.01*F) < 1e-12*0.01*F && abs(p(1,3)) < 1e-25 && abs(p(2,3)) < 1e-25, 'IR torque %.4e vs %.4e', p(3,3), 0.01*F);
    m = sprintf('albedo %.2e Pa, IR %.2e Pa at 500 km; IR torque %.2e N m', pa, pi_, p(3,3));
end

function m = t_fidelity_refused()
%T_FIDELITY_REFUSED  A part that leaves out a value its device reads is refused by name.
    R = asils.util.root(); dd = fullfile(R, 'store', 'sized', sprintf('zz_test_%06d', randi(1e6)));
    mkdir(fullfile(dd, 'parts')); mkdir(fullfile(dd, 'products'));
    c = onCleanup(@() rmdir(dd, 's'));
    base = asils.util.readjson(fullfile(R, 'data', 'products', 'TRN-P-3U-RW-RCS.json'));
    fills = base.fill; if ~iscell(fills), fills = num2cell(fills); end
    cases = {'coils', 'time_constant_s'; 'wheels', 'motor_kt_Nm_per_A'; 'wheels', 'friction_static_Nm'; 'wheels', 'speed_max_rad_s'; ...
             'star_tracker', 'moon_exclusion_rad'; 'star_tracker', 'blind_recovery_s'; 'star_tracker', 'noise_doubling_rate_rad_s'; 'gnss', 'latency_s'};
    for k = 1:size(cases, 1)
        slot = cases{k, 1}; key = cases{k, 2};
        i = find(cellfun(@(f) strcmp(f.slot, slot), fills));
        p = asils.util.readjson(fullfile(R, 'data', 'parts', [fills{i}.part '.json']));
        p.nominal = rmfield(p.nominal, key); p.part_number = 'T-EDIT';
        put_(fullfile(dd, 'parts', 'T-EDIT.json'), p);
        pr = base; f2 = fills; f2{i}.part = 'T-EDIT'; pr.fill = f2; pr.id = 'T-EDIT';
        put_(fullfile(dd, 'products', 'T-EDIT.json'), pr);
        try
            asils.product.load('T-EDIT'); error('not refused');
        catch e
            assert(~isempty(strfind(e.message, key)), '%s %s: %s', slot, key, e.message);
        end
    end
    m = sprintf('%d missing values refused by name', size(cases, 1));
end

function put_(f, s)
    fid = fopen(f, 'w'); fwrite(fid, jsonencode(s)); fclose(fid);
end

function m = t_chains_from_part()
%T_CHAINS_FROM_PART  model = 'image' and level = 'chain' read every value from the part: one left out is refused by name,
%   as is a model or level there is none of; the image model and the Sun chain answer through the run.
    R = asils.util.root(); dd = fullfile(R, 'store', 'sized', sprintf('zz_test_%06d', randi(1e6)));
    mkdir(fullfile(dd, 'parts')); mkdir(fullfile(dd, 'products'));
    c = onCleanup(@() rmdir(dd, 's'));
    base = asils.util.readjson(fullfile(R, 'data', 'products', 'TRN-P-3U-IMG.json'));
    fills = base.fill; if ~iscell(fills), fills = num2cell(fills); end
    ist = find(cellfun(@(f) strcmp(f.slot, 'star_tracker'), fills)); isun = find(cellfun(@(f) strcmp(f.slot, 'sun_sensors'), fills));
    cam = struct('detector_px', 256, 'psf_sigma_px', 1.2, 'flux_mag6_e', 3000, 'background_e', 50, 'read_noise_e', 8, ...
        'centroid_k_sigma', 5, 'max_spots', 20, 'id_tol_rad', 2e-4, 'id_mag_tol', 0.25, 'fit_tol_rad', 1e-4);
    hd = struct('aperture_side_m', 1e-3, 'aperture_height_m', 0.6e-3, 'current_noise_frac', 0.005, 'current_min_frac', 0.05);
    chain_parts_(R, dd, cam, hd, ''); chain_product_(dd, base, fills, ist, isun, 'image', 'chain');
    dv = asils.product.load('T-CHAINS');
    assert(dv.st.model == 2 && dv.st.cam.n == 256 && dv.sun.rec.chain && dv.sun.rec.head.h == 0.6e-3, 'values from the part');
    keys = [fieldnames(cam); fieldnames(hd)];
    for k = 1:numel(keys)
        chain_parts_(R, dd, cam, hd, keys{k});
        try, asils.product.load('T-CHAINS'); error('not refused'); catch e
            assert(~isempty(strfind(e.message, keys{k})), '%s: %s', keys{k}, e.message);
        end
    end
    chain_parts_(R, dd, cam, hd, '');
    for bad = {{'pinhole', 'chain', 'model pinhole'}, {'image', 'currents', 'level currents'}}
        chain_product_(dd, base, fills, ist, isun, bad{1}{1}, bad{1}{2});
        try, asils.product.load('T-CHAINS'); error('not refused'); catch e
            assert(~isempty(strfind(e.message, bad{1}{3})), '%s', e.message);
        end
    end
    m = sprintf('%d values refused by name; unknown model and level refused', numel(keys));
end

function chain_parts_(R, dd, cam, hd, drop)
    p = asils.util.readjson(fullfile(R, 'data', 'parts', 'SYN-ST-1.json'));
    for k = fieldnames(cam)', if ~strcmp(k{1}, drop), p.nominal.(k{1}) = cam.(k{1}); end, end
    p.part_number = 'T-ST'; put_(fullfile(dd, 'parts', 'T-ST.json'), p);
    p = asils.util.readjson(fullfile(R, 'data', 'parts', 'SYN-SUN-1.json'));
    for k = fieldnames(hd)', if ~strcmp(k{1}, drop), p.nominal.(k{1}) = hd.(k{1}); end, end
    p.part_number = 'T-SUN'; put_(fullfile(dd, 'parts', 'T-SUN.json'), p);
end

function chain_product_(dd, base, fills, ist, isun, model, level)
    pr = base; f2 = fills; f2{ist}.part = 'T-ST'; f2{ist}.model = model; f2{isun}.part = 'T-SUN'; f2{isun}.level = level;
    pr.fill = f2; pr.id = 'T-CHAINS'; put_(fullfile(dd, 'products', 'T-CHAINS.json'), pr);
end

function m = t_streams()
%T_STREAMS  The run's named streams are the engine's (adcs-sim-core rng.rs): FNV-1a of the name, SplitMix64; the kept
%   blocks of the runtime give the draws one at a time would.
    s = asils.devices.stream(1, 'gyro'); s2 = s; x = zeros(1, 600); y = x;
    for k = 1:600, [x(k), s] = asils.pc.stream_normal(s); end
    for k = 1:600
        [u1, s2] = asils.pc.stream_uniform(s2); %#ok<ASGLU>
    end
    t = asils.devices.stream(1, 'gyro');
    for k = 1:300, [y(k), t] = asils.pc.stream_uniform(t); end
    assert(all(isfinite(x)) && abs(mean(x)) < 0.15 && abs(std(x) - 1) < 0.1, 'normal draws');
    assert(all(y(1:300) > 0 & y(1:300) < 1), 'uniform draws');
    assert(isequal(s(3:4), s2(3:4)), 'two uniforms a normal pair');
    m = sprintf('600 normal draws: mean %.3f, std %.3f', mean(x), std(x));
end

function m = t_checkpoint()
%T_CHECKPOINT  A run cut short goes on from its checkpoint to the same end as a run flown whole.
    f = [tempname '.ckpt'];
    a = asils.run('nadir_hold_ais', 'cases/ais_3u.csv', 'set', struct('engine__duration_s', 12), 'quiet', true);
    b = asils.run('nadir_hold_ais', 'cases/ais_3u.csv', 'set', struct('engine__duration_s', 12), 'quiet', true, 'checkpoint', f, 'checkpoint_s', 0);
    assert(exist(f, 'file') ~= 2, 'a whole run leaves no checkpoint');
    assert(isequal(a.q, b.q) && isequal(a.w, b.w), 'a run with checkpoints is the same run');
    m = 'checkpointed every tick: the same trajectory, the checkpoint removed at the end';
end

function m = t_shell()
%T_SHELL  A program is run the same way on POSIX and Windows (asils.util.shell, F1 of docs/PLAN_3_0.md): the variables it
%   needs reach it, and are put back as they were after it, even when the call fails; a quoted program with quoted words
%   keeps its quotes through Windows' cmd /c.
    k = 'TRINETRA_T_SHELL'; old = getenv(k); c = onCleanup(@() setenv(k, old)); %#ok<NASGU>
    if ispc, show = sprintf('echo [%%%s%%]', k); else, show = sprintf('echo "[$%s]"', k); end
    setenv(k, 'before');
    [rc, txt] = asils.util.shell(show, {k, 'a b'});
    assert(rc == 0 && ~isempty(strfind(txt, '[a b]')), 'the variable reaches the program: %s', txt);
    assert(strcmp(getenv(k), 'before'), 'put back after the call: "%s"', getenv(k));
    setenv(k, '');
    [rc, ~] = asils.util.shell([asils.util.shellq(fullfile(tempdir, 'no such program here')) ' 2>&1'], {k, 'x'});
    assert(rc ~= 0 && isempty(getenv(k)), 'a call that fails is refused and puts the variable back');
    exe = asils.util.engine(); out = [tempname '.fswcfg'];
    [rc, txt] = asils.util.shell(sprintf('%s params %s --case %s --out %s 2>&1', asils.util.shellq(exe), ...
        asils.util.shellq('nadir_hold_ais'), asils.util.shellq(fullfile(asils.util.root(), 'cases', 'ais_3u.csv')), asils.util.shellq(out)), ...
        {'ADCS_ROOT', asils.util.root()});
    assert(rc == 0 && exist(out, 'file') == 2, 'the engine, quoted with quoted words: %s', txt);
    delete(out);
    m = 'variables reach the program and are put back (also on failure); quoted program and words run';
end

function m = t_platform()
%T_PLATFORM  The twin names this computer's system as its zip names bin/<system>/ (docs/PLAN_3_0.md A2): every machine
%   the suite runs on (Linux, Windows, macOS on x86_64 or arm64) is one of the four the zip carries programs for.
    p = asils.util.platform();
    sys4 = {'windows-x86_64', 'linux-x86_64', 'macos-arm64', 'macos-x86_64'};
    assert(any(strcmp(p, sys4)), 'this computer (%s) named "%s", none of the zip''s systems', computer(), p);
    assert(strcmp(p(1:3), ifelse_(ispc, 'win', ifelse_(ismac, 'mac', 'lin'))), 'the system''s name %s is not this OS', p);
    m = sprintf('%s (%s)', p, computer());
end

function y = ifelse_(c, a, b)
    if c, y = a; else, y = b; end
end

function m = t_engine_parity()
%T_ENGINE_PARITY  The twin and the engine fly the same run value for value: the design's models and flight software in
%   both, the same blob, the same named streams (the engine's channels are written to 9 digits).
    R = asils.util.root(); out = tempname(); mkdir(out); c = onCleanup(@() rmdir(out, 's'));
    [rc, txt] = asils.util.shell(sprintf('%s run fine_hold_img --set engine.duration_s=10 --out %s --quiet', asils.util.shellq(asils.util.engine()), asils.util.shellq(fullfile(out, 'eng'))), {'ADCS_ROOT', R});
    assert(rc == 0, 'engine: %s', txt);
    rec = asils.run('fine_hold_img', 'cases/ais_img_3u.csv', 'set', struct('engine__duration_s', 10), 'quiet', true);
    asils.rec.write(rec, fullfile(out, 'twin'));
    A = csv_(fullfile(out, 'twin', 'channels.csv')); E = csv_(fullfile(out, 'eng', 'channels.csv'));
    % B4 (docs/PLAN_3_0.md): both records hold the truth attitude quaternion and the position, which the 3D views draw from
    for k = {'q_x', 'q_y', 'q_z', 'q_w', 'r_x_m', 'r_y_m', 'r_z_m'}
        assert(isfield(A, k{1}) && isfield(E, k{1}), 'channels.csv records %s (twin %d, engine %d)', k{1}, isfield(A, k{1}), isfield(E, k{1}));
    end
    names = intersect(fieldnames(A), fieldnames(E)); worst = 0; at = '';
    for i = 1:numel(names)
        a = A.(names{i}); e = E.(names{i}); ok = isfinite(a) & isfinite(e) & abs(e) > 1e-20;
        d = max([0; abs(a(ok) - e(ok))./max(abs(e(ok)), 1e-300)]);
        if d > worst, worst = d; at = names{i}; end
    end
    assert(worst < 1e-7, 'twin and engine differ by %.2e (%s)', worst, at);
    m = sprintf('%d channels x %d samples: worst relative difference %.1e (9-digit files)', numel(names), numel(A.t_s), worst);
end

function S = csv_(f)
    fid = fopen(f); h = strsplit(fgetl(fid), ','); fclose(fid);
    M = dlmread(f, ',', 1, 0);
    S = struct();
    for i = 1:numel(h), S.(matlab.lang.makeValidName(h{i})) = M(:, i); end
end

function m = t_physics_vectors()
    % translator = interpreter: the vectors the pseudocode's interpreter drew through the MATLAB translations: the
    % design's relations and every group's computing rows (+asils/+relations), and the language's own test
    % (+asils/+pcselftest). Bit for bit where a function uses no transcendental; else within 1e-12 relative.
    here = fileparts(mfilename('fullpath'));
    pk = {'physics_vectors.json', 'asils.relations'; 'pcselftest_vectors.json', 'asils.pcselftest'; ...
          'groups_vectors.json', 'asils.relations'};
    n = 0; exact = 0; vals = 0; worst = 0;
    for p = 1:size(pk, 1)
        v = jsondecode(fileread(fullfile(here, '..', 'data', pk{p, 1})));
        call = str2func([pk{p, 2} '.call']); call_seq = str2func([pk{p, 2} '.call_seq']);
        names = fieldnames(v.vectors);
        for i = 1:numel(names)
            e = v.vectors.(names{i}); name = regexprep(names{i}, '__', '::', 'once');   % jsondecode writes :: as __
            if isfield(v, 'library') && isfield(v.library, names{i}), name = v.library.(names{i}); end
            sets = e.sets;
            for k = 1:numel(sets)
                if iscell(sets), s = sets{k}; else, s = sets(k); end
                if isfield(e, 'proc') && e.proc
                    c = s.calls; X = []; W = {};
                    for j = 1:numel(c)
                        if iscell(c), cj = c{j}; else, cj = c(j); end
                        X = [X, from_bits(cj.in_bits)]; W{end + 1} = from_bits(cj.out_bits); %#ok<AGROW>
                    end
                    Y = call_seq(name, X); got = Y(:); want = vertcat(W{:});
                else
                    got = call(name, from_bits(s.in_bits)); want = from_bits(s.out_bits);
                end
                assert(numel(got) == numel(want), '%s: %d outputs, wanted %d', name, numel(got), numel(want));
                for j = 1:numel(want)
                    err = abs(got(j) - want(j))/max(abs(want(j)), 1e-300);
                    vals = vals + 1; exact = exact + (got(j) == want(j)); worst = max(worst, err);
                    assert(got(j) == want(j) || (~e.exact && err < 1e-12), '%s: MATLAB %.17g, interpreter %.17g', name, got(j), want(j));
                end
                n = n + 1;
            end
        end
    end
    m = sprintf('%d vectors, %d of %d values bit for bit, worst %.1e', n, exact, vals, worst);
end

function x = from_bits(b)
    % [high, low] 32-bit words of each double (jsondecode does not read decimals exactly)
    b = reshape(b, [], 2);
    x = zeros(size(b, 1), 1);
    for i = 1:size(b, 1), x(i) = typecast(uint32([b(i, 2), b(i, 1)]), 'double'); end
end
