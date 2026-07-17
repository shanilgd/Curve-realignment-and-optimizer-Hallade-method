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
from scipy.optimize import linprog, minimize
from scipy.sparse import lil_matrix

def calc_slew_matrix(N):
    L_mat = np.tril(np.ones((N, N)))
    L_shift = np.tril(np.ones((N, N)), -1)
    return -2.0 * L_shift @ L_mat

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
        
            output = solve_l1(data, stns, v_ex, locked, N, active_indices, n_active, sum_ex, w_active, w_sum_ex, Z)
            
            print(json.dumps(output, cls=NumpyEncoder), flush=True)
        
        except Exception as e:
            print(json.dumps({"success": False, "error": str(e)}), flush=True)

if __name__ == "__main__":
    main()




