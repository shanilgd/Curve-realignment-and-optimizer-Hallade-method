import sys

import json
import numpy as np

class NumpyEncoder(json.JSONEncoder):
    def default(self, obj):
        if isinstance(obj, np.integer):
            return int(obj)
        if isinstance(obj, np.floating):
            return float(obj)
        if isinstance(obj, np.ndarray):
            return obj.tolist()
        return super(NumpyEncoder, self).default(obj)

import numpy as np
from scipy.optimize import linprog, minimize, LinearConstraint, Bounds
from scipy.sparse import lil_matrix

def calc_slew_matrix(N):
    L_mat = np.tril(np.ones((N, N)))
    L_shift = np.tril(np.ones((N, N)), -1)
    return -2.0 * L_shift @ L_mat

def _independent_eq_rows(A_eq, b_eq, tol=1e-10):
    """Prune linearly dependent equality rows so SLSQP/trust-constr never hits a singular KKT subproblem."""
    if A_eq.shape[0] == 0:
        return A_eq, b_eq
    kept_A = []
    kept_b = []
    Q = np.zeros((A_eq.shape[1], 0))
    for i in range(A_eq.shape[0]):
        row = A_eq[i]
        norm = np.linalg.norm(row)
        if norm < tol:
            continue
        r_norm = row / norm
        if Q.shape[1] == 0:
            Q = r_norm.reshape(-1, 1)
            kept_A.append(row)
            kept_b.append(b_eq[i])
        else:
            proj = r_norm - Q @ (Q.T @ r_norm)
            proj_norm = np.linalg.norm(proj)
            if proj_norm > 1e-8:
                Q = np.hstack([Q, (proj / proj_norm).reshape(-1, 1)])
                kept_A.append(row)
                kept_b.append(b_eq[i])
    if not kept_A:
        return np.zeros((0, A_eq.shape[1])), np.zeros(0)
    return np.vstack(kept_A), np.array(kept_b)


def solve_l2(data, stns, v_ex, locked, N, active_indices, n_active, sum_ex, w_active, w_sum_ex, Z):
    """
    True Quadratic L2 Smoothness Solver for 'l2' (Gentle Slew) and 'hard' (Design Mode).
    Minimizes sum((D2 v_pro)^2) + 0.01 * sum((D1 v_pro)^2) + w_slew * sum(slew^2)
    subject to exact Hallade closure, locked versines, Design Mode circular flats,
    per-station / global slew limits, and max versine gradient limits.
    """
    mode = data.get("mode", "l2")
    limit = data.get("slew_limit")
    max_slew_in = data.get("max_slew_in", [])
    max_slew_out = data.get("max_slew_out", [])
    max_grad = data.get("max_gradient")
    circ_ranges = data.get("circ_ranges", []) if mode == "hard" else []

    M_slew = calc_slew_matrix(N)

    # Eliminate locked variables cleanly so locks are satisfied to exact machine precision
    v_base = np.zeros(N, dtype=float)
    free_mask_full = np.zeros(N, dtype=bool)
    free_mask_full[active_indices] = True
    for i in range(N):
        if i < len(locked) and locked[i] is not None:
            v_base[i] = float(locked[i])
            free_mask_full[i] = False

    free_indices = np.where(free_mask_full)[0]
    n_free = len(free_indices)

    # Trivial case: every active station is locked
    if n_free == 0:
        final_slew = M_slew @ (v_base - v_ex)
        return {
            "success": True,
            "v_pro": [round(float(x), 4) for x in v_base],
            "slew": [float(x) for x in np.round(final_slew, 2)],
            "max_slew": float(np.max(np.abs(final_slew))),
            "smoothness": round(float(np.sum(np.abs(np.diff(v_base)))), 2) if N > 1 else 0.0,
            "limit_used": float(limit) if limit is not None else None
        }

    Z_free = np.zeros((N, n_free), dtype=float)
    for j, idx in enumerate(free_indices):
        Z_free[idx, j] = 1.0

    SZ_f = M_slew @ Z_free
    s_base = M_slew @ (v_base - v_ex)  # slew = SZ_f @ x_free + s_base

    # Variable bounds for unlocked active stations
    v_cap = max(300.0, float(np.max(np.abs(v_ex))) + 100.0)
    lb = np.full(n_free, -v_cap, dtype=float)
    ub = np.full(n_free, v_cap, dtype=float)

    # Slew bounds (exact per-station convention matching existing solver)
    has_per_stn_lim = any(
        (i < len(max_slew_in) and max_slew_in[i] is not None) or
        (i < len(max_slew_out) and max_slew_out[i] is not None)
        for i in range(N)
    )
    use_slew_constraints = (limit is not None) or has_per_stn_lim
    slew_lb = np.full(N, -9999.0, dtype=float)
    slew_ub = np.full(N, 9999.0, dtype=float)
    if use_slew_constraints:
        stn_default = abs(float(limit)) if limit is not None else 9999.0
        for i in range(N):
            l_in = abs(float(max_slew_in[i])) if (i < len(max_slew_in) and max_slew_in[i] is not None) else stn_default
            l_out = abs(float(max_slew_out[i])) if (i < len(max_slew_out) and max_slew_out[i] is not None) else stn_default
            is_rh = (v_ex[i] >= 0) if abs(v_ex[i]) > 5.0 else (sum_ex >= 0)
            slew_lb[i] = -l_in if is_rh else -l_out
            slew_ub[i] = l_out if is_rh else l_in

    # Equality constraints: Hallade area & moment closure + hard Design Mode plateaus
    w_full = np.arange(N, 0, -1, dtype=float)
    eq_rows = [np.ones(n_free), w_full[free_indices]]
    eq_vals = [float(sum_ex - np.sum(v_base)), float(w_sum_ex - np.dot(w_full, v_base))]
    hard_pairs = []
    if mode == "hard":
        free_lookup = {idx: j for j, idx in enumerate(free_indices)}
        for c_start, c_end in circ_ranges:
            for i in range(int(c_start), int(c_end)):
                if i < 0 or i + 1 >= N:
                    continue
                hard_pairs.append((i, i + 1))
                j1 = free_lookup.get(i)
                j2 = free_lookup.get(i + 1)
                if j1 is None and j2 is None:
                    if abs(v_base[i] - v_base[i + 1]) > 1e-4:
                        return {
                            "success": False,
                            "error": "Design Mode range conflicts with manually locked versines."
                        }
                else:
                    row = np.zeros(n_free)
                    rhs = v_base[i + 1] - v_base[i]
                    if j1 is not None:
                        row[j1] = 1.0
                    if j2 is not None:
                        row[j2] = -1.0
                    eq_rows.append(row)
                    eq_vals.append(rhs)

    A_eq_raw = np.vstack(eq_rows)
    b_eq_raw = np.array(eq_vals, dtype=float)

    # First & second difference operators
    if N >= 2:
        D1 = np.zeros((N - 1, N), dtype=float)
        for i in range(N - 1):
            D1[i, i] = -1.0
            D1[i, i + 1] = 1.0
        D1_f = D1 @ Z_free
        d1_base = D1 @ v_base
    else:
        D1_f = np.zeros((0, n_free), dtype=float)
        d1_base = np.zeros(0, dtype=float)

    if N >= 3:
        D2 = np.zeros((N - 2, N), dtype=float)
        for i in range(N - 2):
            D2[i, i] = 1.0
            D2[i, i + 1] = -2.0
            D2[i, i + 2] = 1.0
        D2_f = D2 @ Z_free
        d2_base = D2 @ v_base
    else:
        D2_f = np.zeros((0, n_free), dtype=float)
        d2_base = np.zeros(0, dtype=float)

    # Step 1: Deterministic feasibility check & smooth warm-start via HiGHS LP (sparse)
    n_u2 = max(0, N - 2)
    n_lp = n_free + n_u2
    c_lp = np.zeros(n_lp, dtype=float)
    if n_u2 > 0:
        c_lp[n_free:] = 1.0

    A_eq_lp = lil_matrix((A_eq_raw.shape[0], n_lp))
    A_eq_lp[:, :n_free] = A_eq_raw

    n_ub_lp = 2 * n_u2 + (2 * N if use_slew_constraints else 0) + (2 * max(0, N - 1) if (max_grad is not None and N >= 2) else 0)
    A_ub_lp = lil_matrix((n_ub_lp, n_lp))
    b_ub_lp = np.zeros(n_ub_lp, dtype=float)
    r = 0
    for i in range(n_u2):
        # D2_f[i] x - U2_i <= -d2_base[i]
        for j_col in np.nonzero(D2_f[i])[0]:
            A_ub_lp[r, j_col] = D2_f[i, j_col]
        A_ub_lp[r, n_free + i] = -1.0
        b_ub_lp[r] = -d2_base[i]
        r += 1
        # -D2_f[i] x - U2_i <= d2_base[i]
        for j_col in np.nonzero(D2_f[i])[0]:
            A_ub_lp[r, j_col] = -D2_f[i, j_col]
        A_ub_lp[r, n_free + i] = -1.0
        b_ub_lp[r] = d2_base[i]
        r += 1

    if use_slew_constraints:
        for i in range(N):
            for j_col in np.nonzero(SZ_f[i])[0]:
                val = SZ_f[i, j_col]
                A_ub_lp[r, j_col] = val
                A_ub_lp[r + 1, j_col] = -val
            b_ub_lp[r] = slew_ub[i] - s_base[i]
            b_ub_lp[r + 1] = -slew_lb[i] + s_base[i]
            r += 2

    if max_grad is not None and N >= 2:
        mg = abs(float(max_grad))
        for i in range(N - 1):
            for j_col in np.nonzero(D1_f[i])[0]:
                val = D1_f[i, j_col]
                A_ub_lp[r, j_col] = val
                A_ub_lp[r + 1, j_col] = -val
            b_ub_lp[r] = mg - d1_base[i]
            b_ub_lp[r + 1] = mg + d1_base[i]
            r += 2

    bnds_lp = list(zip(lb, ub)) + [(0.0, None)] * n_u2
    res_lp = linprog(
        c_lp,
        A_ub=A_ub_lp.tocsc() if n_ub_lp > 0 else None,
        b_ub=b_ub_lp if n_ub_lp > 0 else None,
        A_eq=A_eq_lp.tocsc(),
        b_eq=b_eq_raw,
        bounds=bnds_lp,
        method="highs"
    )
    if not res_lp.success:
        return {
            "success": False,
            "error": "Optimization failed to find a feasible solution. Try relaxing slew limit, max gradient, or locked versines."
        }

    x0 = np.clip(res_lp.x[:n_free], lb, ub)

    # Step 2: True Quadratic Smoothness optimization (SLSQP + trust-constr fallback)
    A_eq, b_eq = _independent_eq_rows(A_eq_raw, b_eq_raw)

    w_d1 = 0.01
    # When user specifies a global slew limit, allow full use of that budget for maximum smoothness (1e-6 tie-breaker);
    # When blank (Auto), use 3e-4 slew regularization to balance gentle slew with long-stretch smoothing.
    w_slew = 1e-6 if (limit is not None) else 3e-4

    def obj(x):
        d2 = D2_f @ x + d2_base
        d1 = D1_f @ x + d1_base
        sl = SZ_f @ x + s_base
        return float(np.dot(d2, d2) + w_d1 * np.dot(d1, d1) + w_slew * np.dot(sl, sl))

    def jac(x):
        d2 = D2_f @ x + d2_base
        d1 = D1_f @ x + d1_base
        sl = SZ_f @ x + s_base
        return 2.0 * (D2_f.T @ d2 + w_d1 * (D1_f.T @ d1) + w_slew * (SZ_f.T @ sl))

    cons = []
    if A_eq.shape[0] > 0:
        cons.append(LinearConstraint(A_eq, b_eq, b_eq))
    if use_slew_constraints:
        cons.append(LinearConstraint(SZ_f, slew_lb - s_base, slew_ub - s_base))
    if max_grad is not None and N >= 2:
        mg = abs(float(max_grad))
        cons.append(LinearConstraint(D1_f, -mg - d1_base, mg - d1_base))

    def verify_solution(x_cand):
        vp = np.round(v_base + Z_free @ x_cand, 4)
        if abs(np.sum(vp - v_ex)) > 0.05:
            return False, "closure_sum"
        sl = M_slew @ (vp - v_ex)
        if abs(sl[-1]) > 0.15:
            return False, "closure_slew"
        for i in range(N):
            if i < len(locked) and locked[i] is not None:
                if abs(vp[i] - float(locked[i])) > 0.01:
                    return False, f"lock_{i}"
        for i1, i2 in hard_pairs:
            if abs(vp[i1] - vp[i2]) > 0.02:
                return False, f"hard_{i1}"
        if use_slew_constraints:
            if np.any(sl < slew_lb - 0.15) or np.any(sl > slew_ub + 0.15):
                return False, "slew_bound"
        if max_grad is not None and N >= 2:
            if np.max(np.abs(np.diff(vp))) > abs(float(max_grad)) + 0.02:
                return False, "max_grad"
        return True, "ok"

    x_best = None
    warning_msg = None

    res = minimize(
        obj, x0, method="SLSQP", jac=jac,
        bounds=list(zip(lb, ub)), constraints=cons,
        options={"maxiter": 1500, "ftol": 1e-8}
    )
    ok_slsqp, _ = (verify_solution(res.x) if res.success else (False, "slsqp_status"))
    if ok_slsqp:
        x_best = res.x
    else:
        H = 2.0 * (D2_f.T @ D2_f + w_d1 * (D1_f.T @ D1_f) + w_slew * (SZ_f.T @ SZ_f))
        res_tc = minimize(
            obj, x0, method="trust-constr", jac=jac, hess=lambda _x: H,
            bounds=Bounds(lb, ub), constraints=cons,
            options={"maxiter": 800, "gtol": 1e-6, "xtol": 1e-6}
        )
        ok_tc, _ = verify_solution(res_tc.x)
        if ok_tc and (res_tc.success or obj(res_tc.x) <= obj(x0)):
            x_best = res_tc.x
        elif ok_slsqp or (verify_solution(res.x)[0] and obj(res.x) <= obj(x0)):
            x_best = res.x
        else:
            ok_lp, reason_lp = verify_solution(x0)
            if ok_lp:
                x_best = x0
                warning_msg = "QP solver fell back to verified LP solution."
            else:
                return {"success": False, "error": f"Post-solve safety verification failed ({reason_lp})."}

    current_x = np.round(v_base + Z_free @ x_best, 4)
    final_slew = M_slew @ (current_x - v_ex)
    final_max_slew = np.max(np.abs(final_slew))
    smoothness_val = np.sum(np.abs(np.diff(current_x))) if N > 1 else 0.0

    out = {
        "success": True,
        "v_pro": [float(x) for x in current_x],
        "slew": [float(x) for x in np.round(final_slew, 2)],
        "max_slew": float(final_max_slew),
        "smoothness": round(float(smoothness_val), 2),
        "limit_used": float(limit) if limit is not None else None
    }
    if warning_msg:
        out["warning"] = warning_msg
    return out


def solve_l1(data, stns, v_ex, locked, N, active_indices, n_active, sum_ex, w_active, w_sum_ex, Z):
    # Sparse LP Variables:
    # [0 ... n_active - 1] : x_active (v_pro)
    # [n_active ... n_active + N - 1] : V (first sum)
    # [n_active + N ... n_active + 2N - 1] : S (second sum)
    # [n_active + 2N ... n_active + 3N - 2] : U1 (1st derivative)
    # [n_active + 3N - 1 ... n_active + 4N - 4] : U2 (2nd derivative)
    # [n_active + 4N - 3 ... n_active + 5N - 4] : abs_S (Tracking Mode absolute slew)
    
    n_vars = n_active + 5 * N - 3
    
    idx_x = 0
    idx_V = n_active
    idx_S = n_active + N
    idx_U1 = n_active + 2 * N
    idx_U2 = n_active + 3 * N - 1
    idx_abs_S = n_active + 4 * N - 3
    
    # Setup base weights based on mode
    c_obj = np.zeros(n_vars)
    mode = data.get('mode', 'l1')
    
    if mode in ['l2', 'hard']:
        # Gentle Tracking Mode (L2-like): 
        # Focus on second difference (U2) to create rounded, smooth, parabola-like curves.
        # Stronger pull on Slew to keep it tracking the original curve shape.
        c_obj[idx_U1 : idx_U2] = 0.1
        c_obj[idx_U2 : idx_abs_S] = 1.0
        c_obj[idx_abs_S : n_vars] = 0.1
    else:
        # Perfect Trapezoid Mode (L1):
        # Focus purely on first difference (U1) to create sharp blocky trapezoids.
        # Tiny pull on slew just to anchor the curve.
        c_obj[idx_U1 : idx_U2] = 1.0
        c_obj[idx_U2 : idx_abs_S] = 0.01
        c_obj[idx_abs_S : n_vars] = 0.001
    
    bounds = []
    is_positive_curve = (sum_ex >= 0)
    
    # Bounds for x_active
    for i in range(n_active):
        bounds.append((-300, 300))
        
    # Bounds for V
    for i in range(N):
        bounds.append((None, None))
        
    # Bounds for S (Placeholder, will be overwritten by binary search limits)
    for i in range(N):
        bounds.append((None, None))
        
    # Bounds for U1
    for i in range(N - 1):
        bounds.append((0, None))
        
    # Bounds for U2
    for i in range(N - 2):
        bounds.append((0, None))
        
    # Bounds for abs_S
    for i in range(N):
        bounds.append((0, None))
        
    # Apply explicit locks to bounds
    for i in range(N):
        if i < len(locked) and locked[i] is not None:
            if i in active_indices:
                act_idx = np.where(active_indices == i)[0][0]
                val = float(locked[i])
                bounds[act_idx] = (val, val)
                
    # removed forced zero endpoints
        
    # Global closures perfectly translate to V_end = 0 and S_end = 0
    bounds[idx_V + N - 1] = (0, 0)
    bounds[idx_S + N - 1] = (0, 0)

    # A_eq builder
    # V_i - V_{i-1} - v_pro_i = -v_ex_i
    # S_i - S_{i-1} - V_{i-1} = 0
    from scipy.sparse import lil_matrix
    
    # We also need equality constraints for 'hard' mode
    hard_eqs = []
    mode = data.get('mode', 'l1')
    if mode == 'hard':
        circ_ranges = data.get('circ_ranges', [])
        for c_start, c_end in circ_ranges:
            for i in range(int(c_start), int(c_end)):
                if i in active_indices and (i+1) in active_indices:
                    idx1 = np.where(active_indices == i)[0][0]
                    idx2 = np.where(active_indices == i+1)[0][0]
                    hard_eqs.append((idx1, idx2))
                    
    num_eq = 2 * N + len(hard_eqs)
    A_eq = lil_matrix((num_eq, n_vars))
    b_eq = np.zeros(num_eq)
    
    row = 0
    for i in range(N):
        # V equation
        A_eq[row, idx_V + i] = 1.0
        if i > 0:
            A_eq[row, idx_V + i - 1] = -1.0
        if i in active_indices:
            act_idx = np.where(active_indices == i)[0][0]
            A_eq[row, act_idx] = -1.0
        b_eq[row] = -v_ex[i]
        row += 1
        
        # S equation
        A_eq[row, idx_S + i] = 1.0
        if i > 0:
            A_eq[row, idx_S + i - 1] = -1.0
            A_eq[row, idx_V + i] = -1.0
        else:
            A_eq[row, idx_V + i] = -1.0
        b_eq[row] = 0.0
        row += 1
        
    for idx1, idx2 in hard_eqs:
        A_eq[row, idx1] = 1.0
        A_eq[row, idx2] = -1.0
        b_eq[row] = 0.0
        row += 1
    # A_ub builder
    max_grad = data.get("max_gradient")
    num_ub = 2 * (N - 1) + 2 * (N - 2) + 2 * N
    if max_grad is not None:
        num_ub += 2 * (N - 1)
        
    A_ub = lil_matrix((num_ub, n_vars))
    b_ub = np.zeros(num_ub)
    
    row = 0
    # Smoothness U1
    for i in range(N - 1):
        # U1_i >= v_pro_{i+1} - v_pro_i -> -U1_i + v_pro_{i+1} - v_pro_i <= 0
        A_ub[row, idx_U1 + i] = -1.0
        if i+1 in active_indices: A_ub[row, np.where(active_indices == i+1)[0][0]] = 1.0
        if i in active_indices: A_ub[row, np.where(active_indices == i)[0][0]] = -1.0
        b_ub[row] = 0.0
        row += 1
        
        # U1_i >= -(v_pro_{i+1} - v_pro_i) -> -U1_i - v_pro_{i+1} + v_pro_i <= 0
        A_ub[row, idx_U1 + i] = -1.0
        if i+1 in active_indices: A_ub[row, np.where(active_indices == i+1)[0][0]] = -1.0
        if i in active_indices: A_ub[row, np.where(active_indices == i)[0][0]] = 1.0
        b_ub[row] = 0.0
        row += 1
        
    # Smoothness U2
    for i in range(N - 2):
        # U2_i >= v_pro_{i+2} - 2v_pro_{i+1} + v_pro_i
        A_ub[row, idx_U2 + i] = -1.0
        if i+2 in active_indices: A_ub[row, np.where(active_indices == i+2)[0][0]] = 1.0
        if i+1 in active_indices: A_ub[row, np.where(active_indices == i+1)[0][0]] = -2.0
        if i in active_indices: A_ub[row, np.where(active_indices == i)[0][0]] = 1.0
        b_ub[row] = 0.0
        row += 1
        
        A_ub[row, idx_U2 + i] = -1.0
        if i+2 in active_indices: A_ub[row, np.where(active_indices == i+2)[0][0]] = -1.0
        if i+1 in active_indices: A_ub[row, np.where(active_indices == i+1)[0][0]] = 2.0
        if i in active_indices: A_ub[row, np.where(active_indices == i)[0][0]] = -1.0
        b_ub[row] = 0.0
        row += 1
        
    # abs_S >= S (Tracking Mode)
    for i in range(N):
        A_ub[row, idx_abs_S + i] = -1.0
        A_ub[row, idx_S + i] = 1.0
        b_ub[row] = 0.0
        row += 1
        
        A_ub[row, idx_abs_S + i] = -1.0
        A_ub[row, idx_S + i] = -1.0
        b_ub[row] = 0.0
        row += 1
        
    # Max Gradient
    if max_grad is not None:
        for i in range(N - 1):
            if i+1 in active_indices: A_ub[row, np.where(active_indices == i+1)[0][0]] = 1.0
            if i in active_indices: A_ub[row, np.where(active_indices == i)[0][0]] = -1.0
            b_ub[row] = max_grad
            row += 1
            
            if i+1 in active_indices: A_ub[row, np.where(active_indices == i+1)[0][0]] = -1.0
            if i in active_indices: A_ub[row, np.where(active_indices == i)[0][0]] = 1.0
            b_ub[row] = max_grad
            row += 1

    A_eq_sparse = A_eq.tocsc() if num_eq > 0 else None
    A_ub_sparse = A_ub.tocsc() if num_ub > 0 else None
    
    limit = data.get("slew_limit")
    max_slew_in = data.get("max_slew_in", [])
    max_slew_out = data.get("max_slew_out", [])
    
    mode = data.get("mode", "l1")
    if limit is not None:
        limits_to_try = [limit]
    elif mode in ['l2', 'hard']:
        # Auto-detect tightest possible slew for L2 Tracking
        limits_to_try = [10.0, 15.0, 20.0, 25.0, 30.0, 40.0, 50.0, 75.0, 100.0, 200.0, 500.0, None]
    else:
        # L1 Perfect Trapezoid needs room to form its shape. Don't auto-cage it to 10mm.
        limits_to_try = [None]
    
    low = 0
    high = len(limits_to_try) - 1
    best_res = None
    limit_used = None
    
    while low <= high:
        mid = (low + high) // 2
        test_limit = limits_to_try[mid]
        
        test_bounds = list(bounds)
        
        # Apply sparse max slew limits directly to bounds of S
        for i in range(N):
            stn_limit = test_limit if test_limit is not None else 9999.0
            l_in = float(max_slew_in[i]) if (i < len(max_slew_in) and max_slew_in[i] is not None) else stn_limit
            l_out = float(max_slew_out[i]) if (i < len(max_slew_out) and max_slew_out[i] is not None) else stn_limit
            
            is_rh = (v_ex[i] >= 0)
            slew_lower = -l_in if is_rh else -l_out
            slew_upper = l_out if is_rh else l_in
            
            test_bounds[idx_S + i] = (-slew_upper / 2.0, -slew_lower / 2.0)
            
        # Enforce global closure on the final bounds
        test_bounds[idx_S + N - 1] = (0, 0)
        
        from scipy.optimize import linprog
        res_test = linprog(c_obj, A_ub=A_ub_sparse, b_ub=b_ub, A_eq=A_eq_sparse, b_eq=b_eq, bounds=test_bounds, method='highs')
        if res_test.success:
            best_res = res_test
            limit_used = test_limit
            high = mid - 1
        else:
            low = mid + 1
            
    res = best_res
    
    if res is None or not res.success:
        return {"success": False, "error": "LP formulation failed to find a feasible solution. Try relaxing constraints."}
        
    current_x = np.zeros(N)
    current_x[active_indices] = res.x[:n_active]
    
    M_slew = calc_slew_matrix(N)
    final_slew = M_slew @ (current_x - v_ex)
    final_max_slew = np.max(np.abs(final_slew))
    smoothness_val = np.sum(np.abs(np.diff(current_x)))

    return {
        "success": True,
        "v_pro": [round(float(x), 4) for x in current_x],
        "slew": [float(x) for x in np.round(final_slew, 2)],
        "max_slew": float(final_max_slew),
        "smoothness": round(smoothness_val, 2),
        "limit_used": float(limit_used) if limit_used is not None else None
    }



def round_preserving_both_sums(vFloat, vEx, active_indices, max_swap_dist=10):
    N = len(vFloat)
    
    # 1. Dithering (Error-diffusion rounding) to prevent systematic bias on flat plateaus
    x_int = np.zeros(N, dtype=int)
    cumErr = 0.0
    for i in range(N):
        val = vFloat[i] + cumErr
        rounded = int(np.round(val))
        cumErr = val - rounded
        x_int[i] = rounded
        
    target_sum = int(np.sum(vEx))
    weights = np.arange(N, 0, -1)
    target_wsum = int(np.sum(weights * vEx))
    
    # 2. Local-Swap rounding loop to balance sum and weighted sum without ballooning slew
    for iter_idx in range(1000):
        current_sum = int(np.sum(x_int))
        current_wsum = int(np.sum(weights * x_int))
        diff_sum = target_sum - current_sum
        diff_wsum = target_wsum - current_wsum
        
        if diff_sum == 0 and diff_wsum == 0:
            break
            
        error = vFloat - x_int
        if diff_sum != 0:
            step = 1 if diff_sum > 0 else -1
            if step == 1:
                idx_in_active = np.argmax(error[active_indices])
            else:
                idx_in_active = np.argmin(error[active_indices])
            actual_idx = active_indices[idx_in_active]
            x_int[actual_idx] += step
            continue
            
        if diff_wsum != 0:
            best_pair = None
            best_score = -np.inf
            for i in active_indices:
                for dist in range(1, max_swap_dist + 1):
                    for j in [i + dist, i - dist]:
                        if j not in active_indices:
                            continue
                        w_change = j - i
                        if np.sign(w_change) != np.sign(diff_wsum):
                            continue
                        
                        step_size = abs(w_change)
                        remaining = abs(diff_wsum) - step_size
                        if remaining < 0:
                            continue
                            
                        score = step_size + 0.1 * (error[i] - error[j])
                        if score > best_score:
                            best_score = score
                            best_pair = (i, j)
            
            if best_pair:
                i, j = best_pair
                x_int[i] += 1
                x_int[j] -= 1
            else:
                # Local fallback
                fallback_pair = None
                best_reduction = 0
                for i in active_indices:
                    for dist in range(1, max_swap_dist + 1):
                        for j in [i + dist, i - dist]:
                            if j not in active_indices:
                                continue
                            w_change = j - i
                            if np.sign(w_change) != np.sign(diff_wsum):
                                continue
                            reduction = abs(diff_wsum) - abs(diff_wsum - w_change)
                            if reduction > best_reduction:
                                best_reduction = reduction
                                fallback_pair = (i, j)
                if fallback_pair:
                    i, j = fallback_pair
                    x_int[i] += 1
                    x_int[j] -= 1
                else:
                    break
    return x_int

def refine_integer_solution(x_int, v_ex, active_indices, M_slew, max_iterations=1000):
    N = len(x_int)
    
    def calc_max_slew(x):
        slew = M_slew @ (x - v_ex)
        return np.max(np.abs(slew))
        
    current_x = x_int.copy()
    current_slew = calc_max_slew(current_x)
    
    improved = True
    iteration = 0
    while improved and iteration < max_iterations:
        improved = False
        iteration += 1
        
        # 1. Try 4-station swaps
        for i in active_indices[:-1]:
            for j in active_indices[:-1]:
                if abs(i - j) < 2:
                    continue
                test_x = current_x.copy()
                test_x[i] += 1
                test_x[i+1] -= 1
                test_x[j] -= 1
                test_x[j+1] += 1
                
                invalid = False
                for idx in [i, i+1, j, j+1]:
                    lim = (0, 300) if v_ex[idx] >= 0 else (-300, 0)
                    if not (lim[0] <= test_x[idx] <= lim[1]):
                        invalid = True
                        break
                if invalid:
                    continue
                    
                test_slew = calc_max_slew(test_x)
                if test_slew < current_slew - 0.01:
                    current_x = test_x
                    current_slew = test_slew
                    improved = True
                    break
            if improved:
                break
                
        if improved:
            continue
            
        # 2. Try 3-station swaps
        for i in active_indices:
            for k in active_indices:
                if i >= k or (i + k) % 2 != 0:
                    continue
                j = (i + k) // 2
                
                test_x = current_x.copy()
                test_x[i] += 1
                test_x[j] -= 2
                test_x[k] += 1
                
                invalid = False
                for idx in [i, j, k]:
                    lim = (0, 300) if v_ex[idx] >= 0 else (-300, 0)
                    if not (lim[0] <= test_x[idx] <= lim[1]):
                        invalid = True
                        break
                if invalid:
                    continue
                    
                test_slew = calc_max_slew(test_x)
                if test_slew < current_slew - 0.01:
                    current_x = test_x
                    current_slew = test_slew
                    improved = True
                    break
            if improved:
                break
                
    return current_x




def main():
    while True:
        try:
            input_data = sys.stdin.readline()
            if not input_data:
                break
                
            data = json.loads(input_data)
            mode = data.get("mode", "l1")
            stns = data.get("stns", [])
            v_ex = np.array(data.get("v_ex", []), dtype=float)
            locked = data.get("locked_versines", [])
        
            N = len(v_ex)
            if N == 0: return
            
            non_zero_indices = np.where(np.abs(v_ex) > 0.1)[0]
            if len(non_zero_indices) == 0:
                first_active = 0; last_active = N - 1
            else:
                first_active = max(0, non_zero_indices[0] - 3)
                last_active = min(N - 1, non_zero_indices[-1] + 3)
            
            active_indices = np.arange(first_active, last_active + 1)
            n_active = len(active_indices)
            Z = np.zeros((N, n_active))
            for i_active, i_full in enumerate(active_indices): Z[i_full, i_active] = 1.0

            sum_ex = np.sum(v_ex)
            w_full = np.arange(N, 0, -1)
            w_active = w_full[active_indices]
            w_sum_ex = np.sum(w_full * v_ex)
        
            if mode in ("l2", "hard"):
                output = solve_l2(data, stns, v_ex, locked, N, active_indices, n_active, sum_ex, w_active, w_sum_ex, Z)
            else:
                output = solve_l1(data, stns, v_ex, locked, N, active_indices, n_active, sum_ex, w_active, w_sum_ex, Z)
            
            print(json.dumps(output, cls=NumpyEncoder), flush=True)
        
        except Exception as e:
            print(json.dumps({"success": False, "error": str(e)}), flush=True)

if __name__ == "__main__":
    main()




