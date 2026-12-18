function b = budget(fill, lookup)
%ASILS.SIZING.BUDGET  The ADCS's mass / power / volume per fill (design/sizebudget.pc: sizebudget's budget_line and
%   budget_total, S12.13's budget_growth, S13.16's budget_electronics, budget_growth_total and budget_mass; the engine's adcs-design
%   budget). The parts' current best estimate, their growth by maturity (AIAA S-120A; a part's `made`: in-house a new design,
%   bought existing; a propellant is not grown), and the electronics, harness and brackets only where every part's datasheet
%   states electronics_harness_mass_kg, otherwise the owner's 20 % of the line's mass (S13.16, stated by the owner in session,
%   7 Dec 2026; DR-design-007 (a)); the budget says which. fill: a cell of the product's
%   fill entries; lookup: a part number -> its part record.
%   Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
    n = numel(fill);
    items = cell(1, n); ms = zeros(n, 1); ps = ms; pks = ms; vs = ms; gs = ms; es = ms; byallow = false;
    for i = 1:n
        f = fill{i};
        pt = lookup(f.part);
        nm = struct(); if isfield(pt, 'nominal'), nm = pt.nominal; end
        [nn, m, p, pk, v] = asils.models.sizebudget.budget_line(slot_of_(f.slot), count_(f, 'axes_body'), count_(f, 'spin_axes_body'), ...
            count_(f, 'boresights_body'), count_(f, 'normals_body'), num_(nm, 'mass_kg'), num_(nm, 'power_steady_W'), ...
            num_(nm, 'power_W'), num_(nm, 'power_at_max_W'), num_(nm, 'power_peak_W'), num_(nm, 'volume_L'));
        [mat, matword] = maturity_(pt);
        g = asils.models.sizebudget.budget_growth(m, nn*num_(nm, 'propellant_kg'), mat);
        e = asils.models.sizebudget.budget_electronics(nn, num_(nm, 'electronics_harness_mass_kg'), m);
        byallow = byallow || isnan(num_(nm, 'electronics_harness_mass_kg'));
        items{i} = struct('slot', f.slot, 'part', f.part, 'n', nn, 'mass_kg', m, 'growth_kg', g, 'maturity', matword, 'power_W', p, ...
            'power_peak_W', pk, 'volume_L', v);
        ms(i) = m; gs(i) = g; es(i) = e; ps(i) = p; pks(i) = pk; vs(i) = v;
    end
    [cbe, p, pk, v] = asils.models.sizebudget.budget_total(ms, ps, pks, vs, n);
    [growth, elec] = asils.models.sizebudget.budget_growth_total(gs, es, n);
    m = asils.models.sizebudget.budget_mass(cbe, growth, elec);
    if isnan(elec)
        ev = [];
        why = ['not stated: the electronics, harness and brackets of this budget were not given, ' ...
               'so mass_kg is the parts and their growth only and does not close'];
    elseif byallow
        ev = elec;
        why = sprintf(['the owner''s allowance: %.0f %% of the parts'' mass where no datasheet states the electronics, harness and brackets ' ...
                       '(electronics_harness_mass_kg; stated by the owner in session, 7 Dec 2026, DR-design-007); a datasheet''s own value stands ' ...
                       'where a part states one'], 100*asils.models.sizebudget.budget_electronics_fraction());
    else
        ev = elec; why = 'stated by every part''s datasheet';
    end
    b = struct('mass_kg', m, 'mass_cbe_kg', cbe, 'growth_kg', growth, 'electronics_harness_kg', ev, 'electronics_harness', why, ...
        'power_W', p, 'power_peak_W', pk, 'volume_L', v, 'items', {items});
end

function [mat, word] = maturity_(pt)
% a part's maturity from its `made` word (sizebudget's Maturity): in-house a new design, bought existing; neither is refused
    made = asils.util.getf(pt, 'made', '');
    if strcmp(made, 'in-house'), mat = 0; word = 'new_design';
    elseif strcmp(made, 'bought'), mat = 1; word = 'existing';
    else
        error('asils:sizing:refused', 'part %s states no maturity (made: in-house or bought): the mass growth allowance is by maturity (AIAA S-120A) and is not guessed', ...
            asils.util.getf(pt, 'part_number', '?'));
    end
end

function s = slot_of_(w)
% a fill slot's word (adcs-product/1) as sizebudget's Slot
    S = {'coils', 'wheels', 'rings', 'cmg', 'vscmg', 'rcs', 'star_tracker', 'magnetometer', 'sun_sensors', 'gyro', 'gnss', ...
         'earth_sensor', 'coarse_sun_sensors'};
    s = find(strcmp(w, S), 1) - 1;
    if isempty(s), s = 13; end
end
function n = count_(f, key)
% the entries of a fill's list of directions (a cell of rows), -1 when it has none
    n = -1;
    if isfield(f, key)
        x = f.(key);
        if iscell(x), n = numel(x); elseif isnumeric(x) && ~isempty(x), n = size(x, 1); end
    end
end
function x = num_(s, k)
    x = NaN;
    if isfield(s, k) && isnumeric(s.(k)) && isscalar(s.(k)), x = double(s.(k)); end
end
