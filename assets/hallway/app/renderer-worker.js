/* Made by tools/hallway-editor/make-renderer.js. Don't edit it here. */
"use strict";
const ART_FILES = ["av/figure.txt","av/l-0-std-0.png","av/l-0-wlk-0.png","av/l-0-wlk-1.png","av/l-0-wlk-2.png","av/l-0-wlk-3.png","av/l-2-std-0.png","av/l-2-wlk-0.png","av/l-2-wlk-1.png","av/l-2-wlk-2.png","av/l-2-wlk-3.png","av/l-3-std-0.png","av/l-3-wlk-0.png","av/l-3-wlk-1.png","av/l-3-wlk-2.png","av/l-3-wlk-3.png","av/l-4-std-0.png","av/l-4-wlk-0.png","av/l-4-wlk-1.png","av/l-4-wlk-2.png","av/l-4-wlk-3.png","av/l-5-std-0.png","av/l-5-wlk-0.png","av/l-5-wlk-1.png","av/l-5-wlk-2.png","av/l-5-wlk-3.png","av/m-0-std-0.png","av/m-0-wlk-0.png","av/m-0-wlk-1.png","av/m-0-wlk-2.png","av/m-0-wlk-3.png","av/m-2-std-0.png","av/m-2-wlk-0.png","av/m-2-wlk-1.png","av/m-2-wlk-2.png","av/m-2-wlk-3.png","av/m-3-std-0.png","av/m-3-wlk-0.png","av/m-3-wlk-1.png","av/m-3-wlk-2.png","av/m-3-wlk-3.png","av/m-4-std-0.png","av/m-4-wlk-0.png","av/m-4-wlk-1.png","av/m-4-wlk-2.png","av/m-4-wlk-3.png","av/m-5-std-0.png","av/m-5-wlk-0.png","av/m-5-wlk-1.png","av/m-5-wlk-2.png","av/m-5-wlk-3.png","av/s-0-sit-0.png","av/s-0-sit-crr-0.png","av/s-0-sit-drk-0.png","av/s-0-std-0.png","av/s-0-std-crr-0.png","av/s-0-std-drk-0.png","av/s-0-wlk-0.png","av/s-0-wlk-1.png","av/s-0-wlk-2.png","av/s-0-wlk-3.png","av/s-0-wlk-crr-0.png","av/s-0-wlk-crr-1.png","av/s-0-wlk-crr-2.png","av/s-0-wlk-crr-3.png","av/s-1-sit-0.png","av/s-1-sit-crr-0.png","av/s-1-sit-drk-0.png","av/s-1-std-0.png","av/s-1-std-crr-0.png","av/s-1-std-drk-0.png","av/s-1-wlk-0.png","av/s-1-wlk-1.png","av/s-1-wlk-2.png","av/s-1-wlk-3.png","av/s-1-wlk-crr-0.png","av/s-1-wlk-crr-1.png","av/s-1-wlk-crr-2.png","av/s-1-wlk-crr-3.png","av/s-2-sit-0.png","av/s-2-sit-crr-0.png","av/s-2-sit-drk-0.png","av/s-2-std-0.png","av/s-2-std-crr-0.png","av/s-2-std-drk-0.png","av/s-2-wlk-0.png","av/s-2-wlk-1.png","av/s-2-wlk-2.png","av/s-2-wlk-3.png","av/s-2-wlk-crr-0.png","av/s-2-wlk-crr-1.png","av/s-2-wlk-crr-2.png","av/s-2-wlk-crr-3.png","av/s-3-sit-0.png","av/s-3-sit-crr-0.png","av/s-3-sit-drk-0.png","av/s-3-std-0.png","av/s-3-std-crr-0.png","av/s-3-std-drk-0.png","av/s-3-wlk-0.png","av/s-3-wlk-1.png","av/s-3-wlk-2.png","av/s-3-wlk-3.png","av/s-3-wlk-crr-0.png","av/s-3-wlk-crr-1.png","av/s-3-wlk-crr-2.png","av/s-3-wlk-crr-3.png","av/s-4-sit-0.png","av/s-4-sit-crr-0.png","av/s-4-sit-drk-0.png","av/s-4-std-0.png","av/s-4-std-crr-0.png","av/s-4-std-drk-0.png","av/s-4-wlk-0.png","av/s-4-wlk-1.png","av/s-4-wlk-2.png","av/s-4-wlk-3.png","av/s-4-wlk-crr-0.png","av/s-4-wlk-crr-1.png","av/s-4-wlk-crr-2.png","av/s-4-wlk-crr-3.png","av/s-5-sit-0.png","av/s-5-sit-crr-0.png","av/s-5-sit-drk-0.png","av/s-5-std-0.png","av/s-5-std-crr-0.png","av/s-5-std-drk-0.png","av/s-5-wlk-0.png","av/s-5-wlk-1.png","av/s-5-wlk-2.png","av/s-5-wlk-3.png","av/s-5-wlk-crr-0.png","av/s-5-wlk-crr-1.png","av/s-5-wlk-crr-2.png","av/s-5-wlk-crr-3.png","av/s-6-sit-0.png","av/s-6-sit-crr-0.png","av/s-6-sit-drk-0.png","av/s-6-std-0.png","av/s-6-std-crr-0.png","av/s-6-std-drk-0.png","av/s-6-wlk-0.png","av/s-6-wlk-1.png","av/s-6-wlk-2.png","av/s-6-wlk-3.png","av/s-6-wlk-crr-0.png","av/s-6-wlk-crr-1.png","av/s-6-wlk-crr-2.png","av/s-6-wlk-crr-3.png","av/s-7-sit-0.png","av/s-7-sit-crr-0.png","av/s-7-sit-drk-0.png","av/s-7-std-0.png","av/s-7-std-crr-0.png","av/s-7-std-drk-0.png","av/s-7-wlk-0.png","av/s-7-wlk-1.png","av/s-7-wlk-2.png","av/s-7-wlk-3.png","av/s-7-wlk-crr-0.png","av/s-7-wlk-crr-1.png","av/s-7-wlk-crr-2.png","av/s-7-wlk-crr-3.png","fontdump.html","hall/hh_room_hallway/background_pixel.png","hall/hh_room_hallway/door_lower_left.png","hall/hh_room_hallway/door_lower_left_mask.png","hall/hh_room_hallway/door_lower_right.png","hall/hh_room_hallway/door_lower_right_mask.png","hall/hh_room_hallway/door_upper_left.png","hall/hh_room_hallway/door_upper_left_mask.png","hall/hh_room_hallway/door_upper_right.png","hall/hh_room_hallway/door_upper_right_mask.png","hall/hh_room_hallway/entry_lower_left.png","hall/hh_room_hallway/entry_lower_left_mask1.png","hall/hh_room_hallway/entry_lower_left_mask2.png","hall/hh_room_hallway/entry_lower_right.png","hall/hh_room_hallway/entry_lower_right_mask1.png","hall/hh_room_hallway/entry_lower_right_mask2.png","hall/hh_room_hallway/entry_upper_left.png","hall/hh_room_hallway/entry_upper_left_mask.png","hall/hh_room_hallway/entry_upper_left_mask2.png","hall/hh_room_hallway/entry_upper_right.png","hall/hh_room_hallway/entry_upper_right_mask.png","hall/hh_room_hallway/exitshape.png","hall/hh_room_hallway/floor_left_thickness.png","hall/hh_room_hallway/floor_left_thickness2.png","hall/hh_room_hallway/floor_mat_lower_corner.png","hall/hh_room_hallway/floor_mat_lower_crossroad.png","hall/hh_room_hallway/floor_mat_lower_end.png","hall/hh_room_hallway/floor_mat_middle_crossroad.png","hall/hh_room_hallway/floor_mat_side_corner.png","hall/hh_room_hallway/floor_mat_straight.png","hall/hh_room_hallway/floor_mat_upper_corner.png","hall/hh_room_hallway/floor_mat_upper_crossroad.png","hall/hh_room_hallway/floor_mat_upper_end.png","hall/hh_room_hallway/floor_plain_tiles.png","hall/hh_room_hallway/floor_plain_tiles_small.png","hall/hh_room_hallway/floor_right_thickness.png","hall/hh_room_hallway/floor_right_thickness2.png","hall/hh_room_hallway/gh_chair_a_0_4_0.png","hall/hh_room_hallway/gh_sofaa_a_0_4_0.png","hall/hh_room_hallway/gh_sofab_a_0_4_0.png","hall/hh_room_hallway/gh_sofac_a_0_4_0.png","hall/hh_room_hallway/gh_sofatable_a_0_4_0.png","hall/hh_room_hallway/gh_tablea_a_0_6_0.png","hall/hh_room_hallway/gh_table_a_0_6_0.png","hall/hh_room_hallway/h2_gh_chair_a_0_4_0.png","hall/hh_room_hallway/h2_gh_sofaa_a_0_4_0.png","hall/hh_room_hallway/h2_gh_sofab_a_0_4_0.png","hall/hh_room_hallway/h2_gh_sofac_a_0_4_0.png","hall/hh_room_hallway/h2_pillar0_a_0_0_0.png","hall/hh_room_hallway/h2_pillar1_a_0_0_0.png","hall/hh_room_hallway/hiliter_pub.png","hall/hh_room_hallway/hwc_ero_back.png","hall/hh_room_hallway/hwc_ero_front.png","hall/hh_room_hallway/hwc_evergreen_back.png","hall/hh_room_hallway/hwc_evergreen_front.png","hall/hh_room_hallway/hwc_flower_back.png","hall/hh_room_hallway/hwc_flower_front.png","hall/hh_room_hallway/hwc_stone_back.png","hall/hh_room_hallway/hwc_stone_front.png","hall/hh_room_hallway/hwc_walnut_back.png","hall/hh_room_hallway/hwc_walnut_front.png","hall/hh_room_hallway/hwv_evergreen1_a_0_0_0.png","hall/hh_room_hallway/hwv_evergreen2_a_0_0_0.png","hall/hh_room_hallway/hwv_evergreen3_a_0_0_0.png","hall/hh_room_hallway/hwv_evergreen4_a_0_0_0.png","hall/hh_room_hallway/hwv_evergreen5_a_0_0_0.png","hall/hh_room_hallway/hwv_flower1_a_0_0_0.png","hall/hh_room_hallway/hwv_flower2_a_0_0_0.png","hall/hh_room_hallway/hwv_flower3_a_0_0_0.png","hall/hh_room_hallway/hwv_flower4_a_0_0_0.png","hall/hh_room_hallway/hwv_flower5_a_0_0_0.png","hall/hh_room_hallway/hwv_stone1_a_0_0_0.png","hall/hh_room_hallway/hwv_stone2_a_0_0_0.png","hall/hh_room_hallway/hwv_stone3_a_0_0_0.png","hall/hh_room_hallway/hwv_stone4_a_0_0_0.png","hall/hh_room_hallway/hwv_stone5_a_0_0_0.png","hall/hh_room_hallway/hwv_walnut1_a_0_0_0.png","hall/hh_room_hallway/hwv_walnut2_a_0_0_0.png","hall/hh_room_hallway/hwv_walnut3_a_0_0_0.png","hall/hh_room_hallway/hwv_walnut4_a_0_0_0.png","hall/hh_room_hallway/hwv_walnut5_a_0_0_0.png","hall/hh_room_hallway/hw_chair_a_0_0_0.png","hall/hh_room_hallway/hw_chair_a_0_2_0.png","hall/hh_room_hallway/hw_chair_b_0_0_0.png","hall/hh_room_hallway/hw_chair_b_0_2_0.png","hall/hh_room_hallway/hw_chair_sd.png","hall/hh_room_hallway/hw_closet1_a_0_2_0.png","hall/hh_room_hallway/hw_closet3_a_0_2_0.png","hall/hh_room_hallway/hw_ero1_a_0_0_0.png","hall/hh_room_hallway/hw_ero2_a_0_0_0.png","hall/hh_room_hallway/hw_ero3_a_0_0_0.png","hall/hh_room_hallway/hw_ero4_a_0_0_0.png","hall/hh_room_hallway/hw_ero5_a_0_0_0.png","hall/hh_room_hallway/hw_fountain_a_0_0_0.png","hall/hh_room_hallway/hw_painting1_a_0_4_0.png","hall/hh_room_hallway/hw_painting2_a_0_4_0.png","hall/hh_room_hallway/hw_plant_a_0_0_0.png","hall/hh_room_hallway/hw_plant_sd.png","hall/hh_room_hallway/hw_pntg_a_0_0_0.png","hall/hh_room_hallway/hw_shelf_a_0_4_0.png","hall/hh_room_hallway/hw_shelf_sd_4.png","hall/hh_room_hallway/hw_smtble_a_0_0_0.png","hall/hh_room_hallway/hw_smtble_sd.png","hall/hh_room_hallway/hw_sofa1_a_0_2_0.png","hall/hh_room_hallway/hw_sofa2_a_0_2_0.png","hall/hh_room_hallway/hw_sofa3_a_0_2_0.png","hall/hh_room_hallway/hw_sofa3_b_0_2_0.png","hall/hh_room_hallway/hw_statue_a_0_0_0.png","hall/hh_room_hallway/hw_table1_a_0_0_0.png","hall/hh_room_hallway/hw_table1_sd.png","hall/hh_room_hallway/hw_table2_a_0_0_0.png","hall/hh_room_hallway/hw_table2_sd.png","hall/hh_room_hallway/hw_table3_a_0_0_0.png","hall/hh_room_hallway/hw_table3_sd.png","hall/hh_room_hallway/hw_watermatic_a_0_4_0.png","hall/hh_room_hallway/hw_watermatic_sd.png","hall/hh_room_hallway/pillar0_a_0_0_0.png","hall/hh_room_hallway/pillar1_a_0_0_0.png","hall/hh_room_hallway/pillar1_sd.png","hall/hh_room_hallway/stairs_lower_left.png","hall/hh_room_hallway/stairs_lower_left2.png","hall/hh_room_hallway/stairs_lower_right.png","hall/hh_room_hallway/stairs_lower_right2.png","hall/hh_room_hallway/stairs_lower_right_mask1.png","hall/hh_room_hallway/stairs_lower_right_mask2.png","hall/hh_room_hallway/stairs_lower_right_mask3.png","hall/hh_room_hallway/stairs_upper_corner_mask.png","hall/hh_room_hallway/stairs_upper_left.png","hall/hh_room_hallway/stairs_upper_left_corner_mask.png","hall/hh_room_hallway/stairs_upper_left_crossroad_mask.png","hall/hh_room_hallway/stairs_upper_left_mask.png","hall/hh_room_hallway/stairs_upper_left_mask2_corner.png","hall/hh_room_hallway/stairs_upper_left_mask3_corner.png","hall/hh_room_hallway/stairs_upper_left_mask3_straight.png","hall/hh_room_hallway/stairs_upper_left_straight_mask.png","hall/hh_room_hallway/stairs_upper_right.png","hall/hh_room_hallway/stairs_upper_right_crossroad_mask.png","hall/hh_room_hallway/stairs_upper_right_straight_mask.png","hall/hh_room_hallway/wall_lower_left.png","hall/hh_room_hallway/wall_lower_left2.png","hall/hh_room_hallway/wall_lower_left3.png","hall/hh_room_hallway/wall_lower_right.png","hall/hh_room_hallway/wall_lower_right2.png","hall/hh_room_hallway/wall_lower_right3.png","hall/hh_room_hallway/wall_upper_left_basic.png","hall/hh_room_hallway/wall_upper_mask.png","hall/hh_room_hallway/wall_upper_mask2.png","hall/hh_room_hallway/wall_upper_right_basic.png","lamps/globe-lamp.png","lamps/globe-table-lamp.png","lamps/globe-wall-light-back.png","lamps/globe-wall-light.png","lamps/wall-light.png","lift/lift-closed-x.png","lift/lift-closed-y.png","regs.json","signs/custom-sign-back-wall-pole.png","signs/custom-sign-back-wall.png","signs/custom-sign-left-wall-pole.png","signs/custom-sign-left-wall.png","signs/stair-sign-floor-2-pole.png","signs/stair-sign-floor-2.png","signs/stair-sign-the-basement-pole.png","signs/stair-sign-the-basement.png","tele/hh_furni_special_50/s_doorD_a_0_1_1_4_1.png","tele/hh_furni_special_50/s_doorD_b_0_1_1_4_0.png","tele/hh_furni_special_50/s_doorD_b_0_1_1_4_1.png","tele/hh_furni_special_50/s_doorD_c_0_1_1_4_1.png","wall/g_banner_black_x.png","wall/g_banner_black_y.png","wall/g_banner_cream_x.png","wall/g_banner_cream_y.png","wall/g_banner_crimson_x.png","wall/g_banner_crimson_y.png","wall/g_banner_gold_x.png","wall/g_banner_gold_y.png","wall/g_banner_green_x.png","wall/g_banner_green_y.png","wall/g_banner_navy_x.png","wall/g_banner_navy_y.png","wall/g_banner_plum_x.png","wall/g_banner_plum_y.png","wall/g_banner_teal_x.png","wall/g_banner_teal_y.png","wall/g_eggsconce_x.png","wall/g_eggsconce_x_lit.png","wall/g_eggsconce_y.png","wall/g_eggsconce_y_lit.png","wall/g_frame_gilt_L_x.png","wall/g_frame_gilt_L_y.png","wall/g_frame_gilt_M_x.png","wall/g_frame_gilt_M_y.png","wall/g_frame_gilt_S_x.png","wall/g_frame_gilt_S_y.png","wall/g_frame_modern_L_x.png","wall/g_frame_modern_L_y.png","wall/g_frame_modern_M_x.png","wall/g_frame_modern_M_y.png","wall/g_frame_modern_S_x.png","wall/g_frame_modern_S_y.png","wall/g_frame_walnut_L_x.png","wall/g_frame_walnut_L_y.png","wall/g_frame_walnut_M_x.png","wall/g_frame_walnut_M_y.png","wall/g_frame_walnut_S_x.png","wall/g_frame_walnut_S_y.png","wall/g_gh_placard.png","wall/g_gh_placard_r.png","wall/g_gh_plinth_black.png","wall/g_gh_plinth_black_amphora.png","wall/g_gh_plinth_black_celadon.png","wall/g_gh_plinth_black_cup.png","wall/g_gh_plinth_black_ginger.png","wall/g_gh_plinth_black_lacquer.png","wall/g_gh_plinth_black_meiping.png","wall/g_gh_plinth_column.png","wall/g_gh_plinth_column_amphora.png","wall/g_gh_plinth_column_celadon.png","wall/g_gh_plinth_column_cup.png","wall/g_gh_plinth_column_ginger.png","wall/g_gh_plinth_column_lacquer.png","wall/g_gh_plinth_column_meiping.png","wall/g_gh_plinth_marble.png","wall/g_gh_plinth_marble_amphora.png","wall/g_gh_plinth_marble_celadon.png","wall/g_gh_plinth_marble_cup.png","wall/g_gh_plinth_marble_ginger.png","wall/g_gh_plinth_marble_lacquer.png","wall/g_gh_plinth_marble_meiping.png","wall/g_mark_year.png","wall/g_mark_year_2024.png","wall/g_mark_year_2025.png","wall/g_mark_year_2026.png","wall/g_mark_year_2027.png","wall/g_mark_year_2028.png","wall/g_mark_year_2029.png","wall/g_mark_year_2030.png","wall/g_mark_year_2031.png","wall/g_mark_year_2032.png","wall/g_mark_year_r.png","wall/g_mark_year_r_2024.png","wall/g_mark_year_r_2025.png","wall/g_mark_year_r_2026.png","wall/g_mark_year_r_2027.png","wall/g_mark_year_r_2028.png","wall/g_mark_year_r_2029.png","wall/g_mark_year_r_2030.png","wall/g_mark_year_r_2031.png","wall/g_mark_year_r_2032.png","wall/g_mark_year_steel.png","wall/g_mark_year_steel_2024.png","wall/g_mark_year_steel_2025.png","wall/g_mark_year_steel_2026.png","wall/g_mark_year_steel_2027.png","wall/g_mark_year_steel_2028.png","wall/g_mark_year_steel_2029.png","wall/g_mark_year_steel_2030.png","wall/g_mark_year_steel_2031.png","wall/g_mark_year_steel_2032.png","wall/g_mark_year_steel_r.png","wall/g_mark_year_steel_r_2024.png","wall/g_mark_year_steel_r_2025.png","wall/g_mark_year_steel_r_2026.png","wall/g_mark_year_steel_r_2027.png","wall/g_mark_year_steel_r_2028.png","wall/g_mark_year_steel_r_2029.png","wall/g_mark_year_steel_r_2030.png","wall/g_mark_year_steel_r_2031.png","wall/g_mark_year_steel_r_2032.png","wall/g_piclight_x.png","wall/g_piclight_x_lit.png","wall/g_piclight_y.png","wall/g_piclight_y_lit.png","wall/g_plant_bigcactus.png","wall/g_plant_fruittree.png","wall/g_plant_minibonsai.png","wall/g_plant_pineapple.png","wall/g_plant_yukka.png","wall/h_painting1.png","wall/h_painting2.png","wall/h_pntg.png","wall/i_arcade_ff.png","wall/i_arcade_guess.png","wall/i_arcade_odd.png","wall/i_arcade_pura.png","wall/i_arcade_quiz.png","wall/i_arcade_scout.png","wall/i_bar.png","wall/i_barstool.png","wall/i_bar_m.png","wall/i_bigtree.png","wall/i_bigtree_lights.png","wall/i_board.png","wall/i_bookdoor.png","wall/i_bunting.png","wall/i_cabinet.png","wall/i_canes.png","wall/i_chip1.png","wall/i_chip2.png","wall/i_chip3.png","wall/i_crack.png","wall/i_crack2.png","wall/i_custsign.png","wall/i_custsign_m.png","wall/i_damp.png","wall/i_damp_run.png","wall/i_desk.png","wall/i_festoon.png","wall/i_festoon_lit.png","wall/i_fireexit.png","wall/i_fireexit_lit.png","wall/i_fireexit_lit_m.png","wall/i_fireexit_m.png","wall/i_freedoor.png","wall/i_freedoor_m.png","wall/i_garland.png","wall/i_ghost_oval.png","wall/i_ghost_row.png","wall/i_ghost_tall.png","wall/i_ghost_wide.png","wall/i_gift1.png","wall/i_gift10.png","wall/i_gift11.png","wall/i_gift2.png","wall/i_gift3.png","wall/i_gift4.png","wall/i_gift5.png","wall/i_gift6.png","wall/i_gift7.png","wall/i_gift8.png","wall/i_gift9.png","wall/i_guides.png","wall/i_guides_m.png","wall/i_holly.png","wall/i_key.png","wall/i_leetstand.png","wall/i_leetstand2.png","wall/i_leetstand2_r.png","wall/i_leetstand_r.png","wall/i_leet_bill.png","wall/i_leet_bill_m.png","wall/i_leet_poster.png","wall/i_leet_poster_m.png","wall/i_lpsign.png","wall/i_lpsign_m.png","wall/i_mark_scuff.png","wall/i_mark_tile.png","wall/i_panel.png","wall/i_peel_corner.png","wall/i_peel_patch.png","wall/i_peel_small.png","wall/i_peel_strip.png","wall/i_photo.png","wall/i_photo_br.png","wall/i_photo_es.png","wall/i_plant_bay.png","wall/i_plant_bonsai.png","wall/i_plant_cactus.png","wall/i_plant_orange.png","wall/i_plant_palm.png","wall/i_plant_roses.png","wall/i_plant_sunflower.png","wall/i_poster.png","wall/i_poster_m.png","wall/i_rarecase.png","wall/i_ratcase.png","wall/i_rathole.png","wall/i_rc_balloon_air.png","wall/i_rc_balloon_scraps.png","wall/i_rc_balloon_skin.png","wall/i_rc_build_prize1.png","wall/i_rc_build_prize2.png","wall/i_rc_build_prize3.png","wall/i_rc_capsule_bronze.png","wall/i_rc_capsule_silver.png","wall/i_rc_CF_10_coin_gold.png","wall/i_rc_CF_1_coin_bronze.png","wall/i_rc_CF_5_coin_silver.png","wall/i_rc_dark_deepgrove_cyclops.png","wall/i_rc_dark_deepgrove_duck.png","wall/i_rc_dark_deepgrove_mushroom_pot.png","wall/i_rc_dark_floordimmer.png","wall/i_rc_davehologram.png","wall/i_rc_deadduck.png","wall/i_rc_deadduck2.png","wall/i_rc_deadduck3.png","wall/i_rc_deepgrove_cyclops.png","wall/i_rc_deepgrove_duck.png","wall/i_rc_deepgrove_mushroom_pot.png","wall/i_rc_divider_silo1.png","wall/i_rc_drinks.png","wall/i_rc_duck.png","wall/i_rc_duck_devil.png","wall/i_rc_duck_pirate_blk.png","wall/i_rc_duck_pirate_blu.png","wall/i_rc_duck_pirate_grn.png","wall/i_rc_duck_pirate_purp.png","wall/i_rc_duck_pirate_red.png","wall/i_rc_duck_straw.png","wall/i_rc_duck_witch.png","wall/i_rc_earthen_deepgrove_cyclops.png","wall/i_rc_earthen_deepgrove_duck.png","wall/i_rc_earthen_deepgrove_mushroom_pot.png","wall/i_rc_easterduck.png","wall/i_rc_fall_duck.png","wall/i_rc_farm_l_sprinkler.png","wall/i_rc_farm_sprinkler.png","wall/i_rc_ff_c25_clover.png","wall/i_rc_ff_c25_durector.png","wall/i_rc_ff_c25_luckyduck.png","wall/i_rc_floordimmer.png","wall/i_rc_genieduck.png","wall/i_rc_glukko_bottles.png","wall/i_rc_glukko_bowl1.png","wall/i_rc_glukko_duck.png","wall/i_rc_glukko_jar.png","wall/i_rc_glukko_lamp.png","wall/i_rc_glukko_petmush.png","wall/i_rc_glukko_sardine.png","wall/i_rc_hologram.png","wall/i_rc_hotduck.png","wall/i_rc_house2.png","wall/i_rc_hween08_defibs.png","wall/i_rc_hween08_defibs2.png","wall/i_rc_joulutahti.png","wall/i_rc_jp_tray1.png","wall/i_rc_jp_tray2.png","wall/i_rc_jp_tray3.png","wall/i_rc_jp_tray4.png","wall/i_rc_jp_tray5.png","wall/i_rc_jp_tray6.png","wall/i_rc_mushroom_basket.png","wall/i_rc_mushroom_blue_duck.png","wall/i_rc_mushroom_duck.png","wall/i_rc_mushroom_yellow_duck.png","wall/i_rc_obsidian_deepgrove_cyclops.png","wall/i_rc_obsidian_deepgrove_duck.png","wall/i_rc_obsidian_deepgrove_mushroom_pot.png","wall/i_rc_pirate_bottle_1.png","wall/i_rc_pirate_bottle_10.png","wall/i_rc_pirate_bottle_2.png","wall/i_rc_pirate_bottle_3.png","wall/i_rc_pirate_bottle_4.png","wall/i_rc_pirate_bottle_5.png","wall/i_rc_pirate_bottle_6.png","wall/i_rc_pirate_bottle_7.png","wall/i_rc_pirate_bottle_8.png","wall/i_rc_pirate_bottle_9.png","wall/i_rc_prize1.png","wall/i_rc_prize2.png","wall/i_rc_prize3.png","wall/i_rc_pumpcandle.png","wall/i_rc_qt_sum11_petfood.png","wall/i_rc_qt_sum11_shell2.png","wall/i_rc_qt_val11_holoduck.png","wall/i_rc_rcandle.png","wall/i_rc_redhologram.png","wall/i_rc_reinduck.png","wall/i_rc_sheji_divider.png","wall/i_rc_skullcandle.png","wall/i_rc_small_xmastree.png","wall/i_rc_song_disk.png","wall/i_rc_steam_duck.png","wall/i_rc_streetduck.png","wall/i_rc_sunsetcafe_c20_duck.png","wall/i_rc_sushiduck1.png","wall/i_rc_sushiduck2.png","wall/i_rc_sushiduck3.png","wall/i_rc_toby_grave_fire.png","wall/i_rc_toby_mode_lever.png","wall/i_rc_triplecandle.png","wall/i_rc_urban_wpost.png","wall/i_rc_valeduck.png","wall/i_rc_verdigris_deepgrove_cyclops.png","wall/i_rc_verdigris_deepgrove_duck.png","wall/i_rc_verdigris_deepgrove_mushroom_pot.png","wall/i_rc_wcandle.png","wall/i_rc_wrapped_duck.png","wall/i_rc_xmasduck.png","wall/i_scrawl_x.png","wall/i_scrawl_y.png","wall/i_snowman.png","wall/i_staffdoor.png","wall/i_stockings.png","wall/i_swag.png","wall/i_tablelamp.png","wall/i_theatre.png","wall/i_theatre_arch_patch.png","wall/i_theatre_curtains.png","wall/i_theatre_m.png","wall/i_trophy.png","wall/i_view_dawn.png","wall/i_view_day.png","wall/i_view_dusk.png","wall/i_view_night.png","wall/i_view_snow_dawn.png","wall/i_view_snow_day.png","wall/i_view_snow_dusk.png","wall/i_view_snow_night.png","wall/i_window.png","wall/i_wreath.png","wall/i_xmasdrinks.png","wall/i_xmasduck.png","wall/i_xmasfir.png","wall/i_xmasfir2.png","wall/i_xmasfir2_lights.png","wall/i_xmasfir4.png","wall/i_xmasfir4_lights.png","wall/i_xmasfir_lights.png","wall/i_xmaslantern.png","wall/i_xmassmalltree.png","wall/i_xmastree.png","wall/p_autumn_wood.png","wall/p_calm_seas.png","wall/p_gentleman_rat.png","wall/p_gilt_trio.png","wall/p_golden_key.png","wall/p_maze_plan.png","wall/p_moonlit_maze.png","wall/p_old_mountains.png","wall/p_still_life.png"];
/* The small stand-ins for Node, for the renderer in a browser (make-renderer.js). */
class Buffer extends Uint8Array {
    static alloc(n) { return new Buffer(n); }
    static from(x, enc) {
        if (typeof x === "string") { const b = new Buffer(x.length); for (let i = 0; i < x.length; i++) b[i] = x.charCodeAt(i); return b; }
        const b = new Buffer(x.length); b.set(x); return b;
    }
    static concat(list) { let n = 0; for (const b of list) n += b.length; const out = new Buffer(n); let p = 0; for (const b of list) { out.set(b, p); p += b.length; } return out; }
    copy(target, at = 0, from = 0, to = this.length) { target.set(Uint8Array.prototype.subarray.call(this, from, to), at); return to - from; }
    readUInt32BE(p) { return ((this[p] << 24) >>> 0) + (this[p + 1] << 16) + (this[p + 2] << 8) + this[p + 3]; }
    toString(enc, a = 0, b = this.length) { let s = ""; for (let i = a; i < b; i++) s += String.fromCharCode(this[i]); return s; }
}
const ROOT = "/site/tools/hallway-editor/", MAZES = "/site/tools/.cache/maze-list.txt";
const FILES = new Map(), INFLATED = new Map();
let mazeList = "", lastRead = null;
const posix = {
    normalize(p) { const out = []; for (const s of p.split("/")) { if (s === "..") out.pop(); else if (s && s !== ".") out.push(s); } return "/" + out.join("/"); },
    resolve(...a) { let p = ""; for (const s of a) p = String(s).startsWith("/") ? s : p + "/" + s; return posix.normalize(p); },
    join(...a) { return posix.normalize(a.join("/")); },
    sep: "/", dirname(p) { return posix.normalize(p + "/.."); }
};
const relOf = p => { const n = posix.normalize(String(p)); return n.startsWith(ROOT) ? n.slice(ROOT.length) : n; };
const fsShim = {
    existsSync(p) { const r = relOf(p); return FILES.has(r) || r === MAZES; },
    statSync(p) { if (!this.existsSync(p)) throw new Error("No such file: " + p); return { mtimeMs: 1 }; },
    readFileSync(p, enc) {
        const r = relOf(p);
        if (r === MAZES) return mazeList;
        const f = FILES.get(r); if (!f) throw new Error("No such file: " + p);
        lastRead = r;
        if (!enc) return f;
        return enc === "latin1" ? f.toString("latin1") : new TextDecoder().decode(f);
    },
    writeFileSync() { throw new Error("Nothing is written here"); }
};
/* The art was unpacked ahead of time; the one just read is the one being asked for. */
const zlibShim = { inflateSync() { const b = INFLATED.get(lastRead); if (!b) throw new Error("Not unpacked: " + lastRead); return b; } };
const MODULES = {}, LOADED = {};
function requireFrom(dir) {
    return name => {
        if (name === "fs") return fsShim;
        if (name === "path") return posix;
        if (name === "zlib") return zlibShim;
        if (/png-encode\.js$/.test(name)) return { encodePng() { throw new Error("Not in a browser"); } };
        if (/regs\.json$/.test(name)) return JSON.parse(fsShim.readFileSync(ROOT + "art/regs.json", "utf8"));
        const base = name.split("/").pop();
        if (!MODULES[base]) throw new Error("No such module: " + name);
        if (LOADED[base]) return LOADED[base].exports;
        const m = LOADED[base] = { exports: {} };
        MODULES[base].run(m, m.exports, requireFrom(MODULES[base].dir), MODULES[base].dir);
        return m.exports;
    };
}
/* One PNG's compressed part, unpacked, so the reader can carry on without waiting */
async function inflatePng(bytes) {
    const b = Buffer.from(bytes), parts = []; let p = 8;
    while (p < b.length) {
        const len = b.readUInt32BE(p), type = b.toString("latin1", p + 4, p + 8);
        if (type === "IDAT") parts.push(b.subarray(p + 8, p + 8 + len));
        if (type === "IEND") break;
        p += 12 + len;
    }
    const stream = new Blob([Buffer.concat(parts)]).stream().pipeThrough(new DecompressionStream("deflate"));
    return Buffer.from(new Uint8Array(await new Response(stream).arrayBuffer()));
}
/* The art is fetched and unpacked by one thread only, and handed to the rest by the page (9 Nov scan, build 3: every thread
   fetched every file itself, about 4,400 requests an open). What comes through postMessage is a plain Uint8Array, so it's
   given the Buffer's extras back, on the same memory */
const asBuffer = u => new Buffer(u.buffer, u.byteOffset, u.length);
function artOut() { return { files: FILES, inflated: INFLATED }; }
function artIn(a) { for (const [k, v] of a.files) FILES.set(k, asBuffer(v)); for (const [k, v] of a.inflated) INFLATED.set(k, asBuffer(v)); }
async function loadArt(base) {
    let at = 0;
    const one = async () => {
        while (at < ART_FILES.length) {
            const rel = ART_FILES[at++], r = await fetch(base + "art/" + rel.split("/").map(encodeURIComponent).join("/")); if (!r.ok) throw new Error("Couldn't load " + rel);
            const f = Buffer.from(new Uint8Array(await r.arrayBuffer()));
            FILES.set("art/" + rel, f);
            if (rel.endsWith(".png")) INFLATED.set("art/" + rel, await inflatePng(f));
        }
    };
    await Promise.all(Array.from({ length: 8 }, one));
}

MODULES["hw.js"] = { dir: "/site/tools/hallway-editor/render", run: function (module, exports, require, __dirname) {
/* Mock-up renderer for the archive hallway. Pure pixel work in Node. */
const fs = require("fs");
const path = require("path");
const R = path.resolve(__dirname, "../../..").replace(/\\/g, "/") + "/";
const { readPng } = require(R + "tools/png-decode.js");
const { encodePng } = require(R + "tools/png-encode.js");
const S = path.resolve(__dirname, "../art").replace(/\\/g, "/");
const PIECES = S + "/hall/hh_room_hallway/";

const cache = {};
const piece = n => cache[n] || (cache[n] = readPng(PIECES + n + ".png"));
const load = p => cache[p] || (cache[p] = readPng(p));
const hex = h => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];

class Buf {
    constructor(w, h, c) {
        this.w = w; this.h = h; this.d = Buffer.alloc(w * h * 4);
        const [r, g, b] = hex(c || "000000");
        for (let i = 0; i < w * h; i++) { this.d[i * 4] = r; this.d[i * 4 + 1] = g; this.d[i * 4 + 2] = b; this.d[i * 4 + 3] = 255; }
    }
    set(x, y, c) {
        if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
        const p = (y * this.w + x) * 4; this.d[p] = c[0]; this.d[p + 1] = c[1]; this.d[p + 2] = c[2];
    }
    get(x, y) { const p = (y * this.w + x) * 4; return [this.d[p], this.d[p + 1], this.d[p + 2]]; }
    rect(x, y, w, h, c) { const k = typeof c === "string" ? hex(c) : c; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, k); }
    blit(im, x0, y0, o) {
        o = o || {};
        const sc = o.scale || 1, w = im.w, h = im.h;
        const dw = im.d ? 0 : 0;
        const src = im.rgba;
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const sx = o.flip ? w - 1 - x : x;
            const s = (y * w + sx) * 4;
            if (src[s + 3] < 128) continue;
            for (let a = 0; a < sc; a++) for (let b = 0; b < sc; b++) this.set(x0 + x * sc + b, y0 + y * sc + a, [src[s], src[s + 1], src[s + 2]]);
        }
    }
    crop(x, y, w, h) {
        const o = new Buf(w, h, "07060a");
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
            const X = x + i, Y = y + j;
            if (X < 0 || Y < 0 || X >= this.w || Y >= this.h) continue;
            o.set(i, j, this.get(X, Y));
        }
        return o;
    }
    paste(b, x, y, sc) {
        sc = sc || 1;
        for (let j = 0; j < b.h * sc; j++) for (let i = 0; i < b.w * sc; i++) this.set(x + i, y + j, b.get(Math.floor(i / sc), Math.floor(j / sc)));
    }
    /* box-averaged shrink, only ever for the whole-hallway overviews */
    shrink(n) {
        const o = new Buf(Math.floor(this.w / n), Math.floor(this.h / n));
        for (let j = 0; j < o.h; j++) for (let i = 0; i < o.w; i++) {
            let r = 0, g = 0, b = 0;
            for (let a = 0; a < n; a++) for (let c = 0; c < n; c++) { const k = this.get(i * n + c, j * n + a); r += k[0]; g += k[1]; b += k[2]; }
            o.set(i, j, [r / (n * n), g / (n * n), b / (n * n)]);
        }
        return o;
    }
    /* Scale2x (EPX): a clean double of pixel art */
    scale2x() {
        const o = new Buf(this.w * 2, this.h * 2);
        const eq = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
        for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
            const P = this.get(x, y);
            const A = y > 0 ? this.get(x, y - 1) : P, B = x < this.w - 1 ? this.get(x + 1, y) : P, C = x > 0 ? this.get(x - 1, y) : P, D = y < this.h - 1 ? this.get(x, y + 1) : P;
            let e0 = P, e1 = P, e2 = P, e3 = P;
            if (!eq(C, B) && !eq(A, D)) {
                if (eq(C, A)) e0 = A; if (eq(A, B)) e1 = B; if (eq(C, D)) e2 = C; if (eq(D, B)) e3 = B;
            }
            o.set(x * 2, y * 2, e0); o.set(x * 2 + 1, y * 2, e1); o.set(x * 2, y * 2 + 1, e2); o.set(x * 2 + 1, y * 2 + 1, e3);
        }
        return o;
    }
    save(p) { fs.writeFileSync(p, encodePng(this.w, this.h, this.d)); }
}

/* ---------- fonts ---------- */
const dump = fs.readFileSync(S + "/fontdump.html", "latin1");
const m = /<pre id="o">([\s\S]*?)<\/pre>/.exec(dump);
const VOL = JSON.parse(m[1].replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">"));
function textW(s, f) { let w = 0; for (const ch of s) w += (VOL[f || "v"][ch] || VOL.v[" "]).w; return w; }
function text(buf, s, x, y, c, o) {
    o = o || {}; const f = o.font || "v", sc = o.scale || 1, k = typeof c === "string" ? hex(c) : c;
    if (o.center) x -= Math.round(textW(s, f) * sc / 2);
    for (const ch of s) {
        const g = VOL[f][ch] || VOL.v[" "];
        g.rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] === "1") for (let a = 0; a < sc; a++) for (let b = 0; b < sc; b++) buf.set(x + (i - 1) * sc + b, y + (j - 2) * sc + a, k); });
        x += g.w * sc;
    }
    return x;
}

/* The little 3x5 capitals for half-scale signs */
const F3 = {
    A: "010101111101101", B: "110101110101110", C: "011100100100011", D: "110101101101110", E: "111100110100111", F: "111100110100100", G: "011100101101011",
    H: "101101111101101", I: "111010010010111", J: "001001001101010", K: "101101110101101", L: "100100100100111", M: "101111111101101", N: "110101101101101",
    O: "010101101101010", P: "110101110100100", Q: "010101101110011", R: "110101110101101", S: "011100010001110", T: "111010010010010", U: "101101101101111",
    V: "101101101101010", W: "101101111111101", X: "101101010101101", Y: "101101010010010", Z: "111001010100111",
    0: "111101101101111", 1: "010110010010111", 2: "110001010100111", 3: "110001010001110", 4: "101101111001001", 5: "111100110001110", 6: "011100111101111", 7: "111001010010010", 8: "111101111101111", 9: "111101111001110",
    " ": "000000000000000", "%": "101001010100101", "(": "010100100100010", ")": "010001001001010", ".": "000000000000010", ",": "000000000010100", "?": "110001010000010", "$": "011110010011110", "!": "010010010000010", "'": "010010000000000", "-": "000000111000000", "_": "000000000000111"
};

/* ---------- geometry ---------- */
const TW = 32, TH = 16;
class World {
    constructor(cfg) {
        this.cfg = cfg;
        const L = cfg.L, W = cfg.W, A = cfg.A || 0;
        this.ox = (W + A + 10) * 16 + 40; this.oy = (A + 10) * 8 + 170;
        const w = (L + W + 2 * A + 20) * 16 + 80, h = (L + W + 2 * A + 20) * 8 + 300;
        this.b = new Buf(w, h, cfg.void || "07060a");
        this.floorMask = new Uint8Array(w * h);
        this.sprites = []; this.post = []; this.lamps = [];
    }
    S(x, y) { return [Math.round((x - y) * 16) + this.ox, Math.round((x + y) * 8) + this.oy]; }
    /* a point on a wall along x at depth y, h px up: u is px across from x */
    WX(x, y, u, h) { const p = this.S(x, y); return [p[0] + u, p[1] + Math.floor(u / 2) - h]; }
    /* a point on a wall along y at x (faces +x); u px across going -> up-right from (x,y) */
    WY(x, y, u, h) { const p = this.S(x, y); return [p[0] + u, p[1] - Math.floor(u / 2) - h]; }
    isCross(X) { return (this.cfg.cross || []).find(c => X >= c && X < c + this.cfg.C); }
    tileIn(X, Y) {
        const c = this.cfg, L = c.L, W = c.W;
        if (X < 0 || X >= L) return false;
        if (Y >= 0 && Y < W) return true;
        if (c.A && this.isCross(X) !== undefined && Y >= -c.A && Y < W + c.A) return true;
        return false;
    }
}

const srcStraightX = piece("floor_mat_straight");
const srcStraightY = piece("floor_mat_straight");
const srcCross = piece("floor_mat_middle_crossroad");
const srcPlain = piece("floor_plain_tiles");

function modPx(im, flip, mx, my, dx, dy) {
    /* apex of the 8x8 module at (129,0) in the piece, tile pos (mx,my) */
    const px = (mx - my) * 16 + 128 + dx, py = (mx + my) * 8 + dy;
    const sx = flip ? im.w - 1 - px - (im.w - 257 - 1) : px;
    if (sx < 0 || py < 0 || sx >= im.w || py >= im.h) return null;
    const s = (py * im.w + sx) * 4;
    if (im.rgba[s + 3] < 128) return null;
    return [im.rgba[s], im.rgba[s + 1], im.rgba[s + 2]];
}

/* map a corridor cross-position Y (0..W) to a module tile, keeping trim and widening the core */
const acrossMap = (Y, W) => {
    /* Y 0,1 and the last two are plain parquet (null); then the module's own edge and trim; a widened core */
    if (Y < 2 || Y >= W - 2) return null;
    const y = Y - 2, n = W - 4;
    return y < 3 ? y : (y >= n - 3 ? y - (n - 8) : 3 + ((y - 3) % 2));
};
const plainAt = (X, Y, dx, dy) => modPx(srcPlain, false, 2 + (((X % 4) + 4) % 4), 2 + (((Y % 4) + 4) % 4), dx, dy);

function floorPass(w, filter) {
    const c = w.cfg, b = w.b;
    for (let sy = 0; sy < b.h; sy++) for (let sx = 0; sx < b.w; sx++) {
        const rx = sx - w.ox, ry = sy - w.oy;
        const fx = (rx + 2 * ry) / 32, fy = (2 * ry - rx) / 32;
        const X = Math.floor(fx), Y = Math.floor(fy);
        if (!w.tileIn(X, Y) || !filter(X, Y)) continue;
        const dx = rx - (X - Y) * 16, dy = ry - (X + Y) * 8;
        let col = null;
        const cr = w.isCross(X);
        if (cr !== undefined) {
            const a = X - cr, C = c.C, A = c.A, W = c.W;
            const cx = 2, cw = C - 4;                     // carpet across the crossing
            const inX = a >= cx && a < cx + cw;
            if (Y >= 0 && Y < W && inX) {
                /* the square middle, with the medallion at its centre */
                const ma = a - cx - (cw - 4) / 2, mb = Y - (W - 4) / 2;
                if (ma >= 0 && ma < 4 && mb >= 0 && mb < 4) col = modPx(srcCross, false, 2 + ma, 2 + mb, dx, dy);
                else col = modPx(srcStraightX, true, 2 + (X % 4), 4, dx, dy);
            } else if (Y >= 0 && Y < W) {
                { const my = acrossMap(Y, W); col = my === null ? plainAt(X, Y, dx, dy) : modPx(srcStraightX, true, 2 + (X % 4), my, dx, dy); }
            } else if (inX) {
                /* the side arm: same carpet, turned to run along y */
                const YY = Y < 0 ? Y + A : Y - W;              // 0..A-1 outward
                const out = Y < 0 ? A - 1 - YY : YY;           // 0 at the corridor, A-1 at the end
                if (out >= A - 1) col = modPx(srcPlain, false, 2 + (X % 4), 2 + (((Y % 4) + 4) % 4), dx, dy);
                else { const aa = acrossMap(a - cx + 2, cw + 4); col = aa === null ? plainAt(X, Y, dx, dy) : modPx(srcStraightY, false, aa, 2 + (((Y % 4) + 4) % 4), dx, dy); }
            } else {
                col = modPx(srcPlain, false, 2 + (X % 4), 2 + (((Y % 4) + 4) % 4), dx, dy);
            }
        } else {
            const my = acrossMap(Y, c.W);
            col = my === null ? plainAt(X, Y, dx, dy) : modPx(srcStraightX, true, 2 + (X % 4), my, dx, dy);
        }
        if (col) { b.set(sx, sy, col); w.floorMask[sy * b.w + sx] = 1; }
    }
}

function edgePass(w) {
    /* the slab's thickness below its visible edges */
    const b = w.b, ND = 13;
    const pal = ["000000", "c79556", "b1804a", "9d7146", "9d7146", "895e39", "000000", "895e39", "4d2312", "895e39", "4d2312", "000000"].map(hex);
    for (let sx = 0; sx < b.w; sx++) for (let sy = b.h - ND - 2; sy > 0; sy--) {
        if (!w.floorMask[sy * b.w + sx] || w.floorMask[(sy + 1) * b.w + sx]) continue;
        const rx = sx - w.ox, ry = sy - w.oy;
        const fy = (2 * ry - rx) / 32, fx = (rx + 2 * ry) / 32;
        /* only the near edges, never the seam behind the main wall */
        const X = Math.floor(fx), Y = Math.floor(fy);
        if (Y < 0) continue;
        for (let d = 0; d < pal.length; d++) {
            if (w.floorMask[(sy + 1 + d) * b.w + sx]) break;
            let k = pal[d];
            if (d >= 1 && d <= 5 && ((sx >> 1) & 3) === 0) k = k.map(v => Math.round(v * .86));
            b.set(sx, sy + 1 + d, k);
        }
    }
}

/* The client's wall piece is 8 tiles of wall (128px) plus a 10px end post, on the right of the x piece and the left of
   the y piece. The wall repeats from fixed points on the map, so a long wall is one unbroken pattern however the floor
   is cut up; the post only goes where the wall really ends (o.noEnd: the wall carries on past this run). */
const WALL_MOD = 128, WALL_POST = 10, WALL_START = 24;
function wallRunX(w, x0, x1, y, o) {
    const raw = w.tallX || piece("wall_upper_right_basic"), seam = w.seamX || raw, T = w.wallTop || 101, b = w.b;
    /* a tile set to full-height dado draws from the piece's dado twin (o.dado says which tiles, o.dadoIm gives the twin); `at` is the column's place along the wall */
    let dadoHere = false;
    const column = (p, i, im = seam, limit = 1e9) => {
        if (dadoHere) im = o.dadoIm(im);
        let n = 0;
        for (let j = 0; j < im.h; j++) {
            if (j - T > Math.floor(i / 2)) continue;
            const s = (j * im.w + i) * 4; if (im.rgba[s + 3] < 128) continue;
            if (n++ >= limit) break;
            b.set(p[0] + i, p[1] - T + j, [im.rgba[s], im.rgba[s + 1], im.rgba[s + 2]]);
        }
        const up = im.above && im.above[i]; if (up) for (const q of up) b.set(p[0] + i, p[1] - T + q[0], [q[1], q[2], q[3]]);
    };
    const half = o && o.half, none = o && o.none, gone = half && (at => half(at) || none(at)), ends = [], lowEnds = [], lowStarts = [], dado = o && o.dado;
    for (let x = Math.floor(x0 / 8) * 8; x < x1; x += 8) {
        const p = w.S(x, y);
        if (p[0] > b.w + 20 || p[0] + 160 < -20 || p[1] - T > b.h + 100 || p[1] + 100 < -20) continue;
        for (let i = 0; i < WALL_MOD; i++) {
            const at = x * 16 + i; if (at < x0 * 16 || at >= x1 * 16) continue;
            if (o && o.col) o.col(at);
            dadoHere = !!dado && dado(at);
            /* a stretch set to half height: the low panelled wall instead. The full wall beside it ends properly, as at any wall's end. */
            if (none && none(at)) continue;
            if (half && half(at)) { o.halfCol(at, p[0] + i, p[1] + Math.floor(i / 2)); if (((at % 16) + 16) % 16 === 15 && at + 1 < x1 * 16 && none(at + 1)) lowEnds.push(Math.floor(at / 16) + 1); if (((at % 16) + 16) % 16 === 0 && (at === x0 * 16 ? !o.noStart : none(at - 1))) lowStarts.push(at / 16);
                /* a dado half wall beside a plain one: its capped wall ends and starts as a wall does, with the post and the piece's first columns */
                if (dadoHere) { if (((at % 16) + 16) % 16 === 15 && at + 1 < x1 * 16 && half(at + 1) && !dado(at + 1)) lowEnds.push(Math.floor(at / 16) + 1); if (((at % 16) + 16) % 16 === 0 && at > x0 * 16 && half(at - 1) && !dado(at - 1)) lowStarts.push(at / 16); }
                continue; }
            const t = Math.floor(at / 16); let from = null;
            if (half) { if (gone((t - 1) * 16) && !o.seamless((t - 1) * 16)) from = t; else if (gone((t - 2) * 16) && !o.seamless((t - 2) * 16)) from = t - 1; }
            if (from !== null && at < from * 16 + WALL_START) column(w.S(from, y), at - from * 16, raw);
            else if (!(o && o.noStart) && at < x0 * 16 + WALL_START) column(w.S(x0, y), at - x0 * 16, raw);
            else column(p, i);
            if (half && ((at % 16) + 16) % 16 === 15 && at + 1 < x1 * 16 && gone(at + 1) && !o.seamless(at + 1)) ends.push(t + 1);
        }
    }
    for (const e of ends) { const p = w.S(e - 8, y); if (o.col) o.col(e * 16 - 1); dadoHere = !!dado && dado(e * 16 - 1); for (let i = WALL_MOD; i < WALL_MOD + WALL_POST; i++) column(p, i, raw); }
    for (const e of lowEnds) { if (o.col) o.col(e * 16 - 1); o.halfEnd(w.S(e, y), e * 16 - 1); }
    for (const e of lowStarts) { if (o.col) o.col(e * 16); o.halfStart(w.S(e, y), e * 16); }
    if (!(o && o.noEnd)) {
        if (o && o.col) o.col(x1 * 16 - 1);
        dadoHere = !!dado && dado(x1 * 16 - 1);
        if (none && none(x1 * 16 - 1)) { /* nothing there to end */ }
        else if (half && half(x1 * 16 - 1)) o.halfEnd(w.S(x1, y), x1 * 16 - 1);
        else { const p = w.S(x1 - 8, y); for (let i = WALL_MOD; i < WALL_MOD + WALL_POST; i++) column(p, i, raw, o && o.endKeep); }
    }
}

function wallRunY(w, x, y0, y1, o) {
    /* along y at fixed x, facing +x. Runs up-right as y falls. */
    const raw = w.tallY || piece("wall_upper_left_basic"), seam = w.seamY || raw, T = w.wallTop || 101, b = w.b, W = WALL_MOD + WALL_POST;
    let dadoHere = false;
    const column = (p, i, im = seam, limit = 1e9) => {
        if (dadoHere) im = o.dadoIm(im);
        let n = 0;
        for (let j = 0; j < im.h; j++) {
            if (j - T > Math.floor((W - i) / 2)) continue;
            const s = (j * im.w + i) * 4; if (im.rgba[s + 3] < 128) continue;
            if (n++ >= limit) break;
            b.set(p[0] - W + i, p[1] - T + j, [im.rgba[s], im.rgba[s + 1], im.rgba[s + 2]]);
        }
        const up = im.above && im.above[i]; if (up) for (const q of up) b.set(p[0] - W + i, p[1] - T + q[0], [q[1], q[2], q[3]]);
    };
    const half = o && o.half, none = o && o.none, gone = half && (at => half(at) || none(at)), ends = [], lowEnds = [], lowStarts = [], dado = o && o.dado;
    for (let y = Math.floor(y0 / 8) * 8; y < y1; y += 8) {
        const p = w.S(x, y);                                     // apex of the module this piece stands on
        if (p[0] - W > b.w + 20 || p[0] < -20 || p[1] - T > b.h + 100 || p[1] + 100 < -20) continue;
        for (let i = WALL_POST; i < W; i++) {
            const at = y * 16 + (W - i); if (at <= y0 * 16 || at > y1 * 16) continue;
            if (o && o.col) o.col(at);
            dadoHere = !!dado && dado(at);
            if (none && none(at)) continue;
            if (half && half(at)) { o.halfCol(at, p[0] - W + i, p[1] + Math.floor((W - i) / 2)); if (((at % 16) + 16) % 16 === 0 && at < y1 * 16 && none(at + 1)) lowEnds.push(at / 16); if (((at % 16) + 16) % 16 === 1 && (at === y0 * 16 + 1 ? !o.noStart : none(at - 1))) lowStarts.push((at - 1) / 16);
                if (dadoHere) { if (((at % 16) + 16) % 16 === 0 && at < y1 * 16 && half(at + 1) && !dado(at + 1)) lowEnds.push(at / 16); if (((at % 16) + 16) % 16 === 1 && at > y0 * 16 + 1 && half(at - 1) && !dado(at - 1)) lowStarts.push((at - 1) / 16); }
                continue; }
            const t = Math.floor((at - 1) / 16); let from = null;
            if (half) { if (gone((t - 1) * 16 + 1) && !o.seamless((t - 1) * 16 + 1)) from = t; else if (gone((t - 2) * 16 + 1) && !o.seamless((t - 2) * 16 + 1)) from = t - 1; }
            if (from !== null && at <= from * 16 + WALL_START) column(w.S(x, from), W - (at - from * 16), raw);
            else if (!(o && o.noStart) && at <= y0 * 16 + WALL_START) column(w.S(x, y0), W - (at - y0 * 16), raw);
            else column(p, i);
            if (half && ((at % 16) + 16) % 16 === 0 && at < y1 * 16 && gone(at + 1) && !o.seamless(at + 1)) ends.push(at / 16);
        }
    }
    for (const e of ends) { const p = w.S(x, e - 8); if (o.col) o.col(e * 16); dadoHere = !!dado && dado(e * 16); for (let i = 0; i < WALL_POST; i++) column(p, i, raw); }
    for (const e of lowEnds) { if (o.col) o.col(e * 16); o.halfEnd(w.S(x, e), e * 16); }
    for (const e of lowStarts) { if (o.col) o.col(e * 16 + 1); o.halfStart(w.S(x, e), e * 16 + 1); }
    if (!(o && o.noEnd)) {
        if (o && o.col) o.col(y1 * 16);
        dadoHere = !!dado && dado(y1 * 16);
        if (none && none(y1 * 16)) { /* nothing there to end */ }
        else if (half && half(y1 * 16)) o.halfEnd(w.S(x, y1), y1 * 16);
        else { const p = w.S(x, y1 - 8); for (let i = 0; i < WALL_POST; i++) column(p, i, raw, o && o.endKeep); }
    }
}

/* ---------- custom art ---------- */
const C = {
    k: hex("000000"), d0: hex("240a02"), d1: hex("450e00"), d2: hex("5a1a06"), d3: hex("712f16"), d4: hex("7d4122"), d5: hex("925030"), d6: hex("af6947"), d7: hex("cb8444"),
    b1: hex("7a4a14"), b2: hex("b47a22"), b3: hex("ddaa63"), b4: hex("f2be70"), b5: hex("ffe7a8"),
    ink: hex("1c0c06"), plate: hex("2b1006"), glow: hex("ffd98a")
};

function door(w, x, y, o) {
    /* A hotel door set into a wall along x: 2 tiles across, 2 panels, brass kick
       and handle, a fanlight over it. u = px across, h = px up. */
    o = o || {};
    const b = w.b, DW = 32, DH = 62;
    const pal = o.pal || {};
    const leaf = pal.leaf || [C.d3, C.d4, C.d5, C.d2, C.d6];   // base, lit, hi, shade, edge
    for (let u = -4; u < DW + 4; u++) for (let h = 0; h < DH + 7; h++) {
        const P = o.mapY ? w.WY(x, y, DW - 1 - u, h) : w.WX(x, y, u, h);
        let c = null;
        const fr = u < 0 || u >= DW || h >= DH;               // the frame
        if (fr) {
            const outer = u === -4 || u === DW + 3 || h === DH + 6;
            const inner = u === -1 || u === DW || h === DH;
            if (outer) c = C.k;
            else if (h === DH + 5 ) c = C.d7;
            else if (inner) c = C.d1;
            else if (u === -3 || h === DH + 4) c = C.d6;
            else if (u >= DW && u === DW + 2) c = C.d2;
            else c = C.d5;
            /* the lintel's little keystone */
            if (h >= DH + 1 && h <= DH + 4 && u >= 13 && u <= 18) c = (u === 13 || h === DH + 4) ? C.b4 : C.b2;
            if (h >= DH + 1 && h <= DH + 4 && (u === 12 || u === 19)) c = C.d1;
        } else if (o.open) {
            /* open: the leaf has swung in; the dark room beyond */
            const leafW = 7;
            if (u < 3) c = u === 0 ? C.d1 : C.d2;                 // jamb in shadow
            else if (u < 3 + leafW) {
                const v = h - (u - 3);                            // leaf recedes as it swings
                c = v > DH - 3 ? hex("0a0506") : u === 3 + leafW - 1 ? C.d5 : ((u & 1) ? C.d3 : C.d2);
                if (v < 2) c = hex("0a0506");
            }
            else {
                const fl = Math.max(0, 8 - h);
                c = h < 7 ? [20 + fl * 4, 12 + fl * 2, 12] : [8, 6, 10];
                if (h === 0) c = C.b2;
            }
        } else {
            /* the jamb the viewer can see, then the door leaf */
            if (u < 2) c = u === 0 ? C.d0 : C.d1;
            else if (h >= DH - 2) c = C.d1;
            else if (h === 0) c = C.k;
            else {
                const lu = u - 2, W = DW - 2;
                c = leaf[0];
                if (lu === 0) c = leaf[4]; else if (lu === W - 1) c = leaf[3];
                const inP = (a, bb) => h >= a && h < bb && lu >= 4 && lu < W - 4;
                const top = inP(33, 57), bot = inP(8, 29);
                if (top || bot) {
                    const a = top ? 33 : 8, bb = top ? 57 : 29;
                    if (lu === 4 || h === bb - 1) c = leaf[3];
                    else if (lu === W - 5 || h === a) c = leaf[2];
                    else if (lu === 5 || h === bb - 2) c = C.d2;
                    else c = ((lu + (h >> 1)) % 7 === 0) ? leaf[0] : leaf[1];
                }
                if (h >= 1 && h <= 5) c = h === 5 ? C.b4 : (h === 1 ? C.b1 : C.b2);    // kick plate
            }
            /* handle on the free side */
            if (u >= 5 && u <= 7 && h >= 28 && h <= 32) c = (h === 32) ? C.b5 : (u === 7 ? C.b1 : C.b3);
            if (o.hover && !fr) c = c.map((v, i) => Math.min(255, v + [26, 18, 4][i]));
        }
        if (c) b.set(P[0], P[1], c);
    }
    /* the door's number-free name sign goes on the wallpaper above */
    if (o.name) w.post.push({ kind: "signX", x: o.mapY ? x : x + 1, y: o.mapY ? y - 1 : y, h: DH + 11, name: o.name, hover: o.hover, alongY: !!o.mapY });
    /* a mat on the floor in front */
    w.mats = w.mats || [];
    if (!o.mapY) w.mats.push({ x, y: y, n: 1, hover: o.hover });
}

function mats(w) {
    /* a short brass-edged runner in front of each far door */
    const b = w.b;
    for (const m of (w.mats || [])) {
        const a = w.S(m.x, m.y);
        for (let t = 0; t < 32; t++) for (let v = 0; v < 18; v++) {
            /* t along x (px), v along y (px) */
            const sx = a[0] + t - v, sy = a[1] + Math.floor(t / 2) + Math.floor(v / 2);
            if (!w.floorMask[sy * b.w + sx]) continue;
            let c = (t + v) % 2 ? hex("3a0a12") : hex("4c1018");
            if (v === 0 || v === 17 || t < 1 || t > 30) c = C.k;
            else if (v === 1 || v === 16 || t < 2 || t > 29) c = C.b3;
            else if (v === 3 || v === 14 || t === 3 || t === 28) c = hex("6e1a14");
            b.set(sx, sy, c);
            if (sx - 1 >= 0) b.set(sx - 1, sy, c);    // close the 2:1 gaps
        }
    }
}

const FloorLamps = require("./floor-lamps.js");
/* A round pleated shade, seen from above, lit from inside: a soft ramp across and up it, with pleats that only
   just show. yb is the middle of its bottom edge, H its height, rb and rt its radius at bottom and top. */
const SHADES = {
    lit: { ramp: ["fff6d6", "ffeebf", "ffe2a6", "fbd28d", "f0bd74", "dda45e", "c48a4a"], glow: "fffdf0", inner: "b98244" },
    off: { ramp: ["efe2c4", "e6d7b6", "dccca8", "cfbd96", "bfab84", "ab9570", "927d5a"], glow: "6e5c42", inner: "54462f" },
    dead: { ramp: ["7a6a52", "705f49", "665641", "5a4b39", "4e4131", "43372a", "382e23"], glow: "2a2018", inner: "3a2e22" }
};
function pleatedShade(b, cx, yb, H, rb, rt, kind, colour) {
    const S = SHADES[kind] || SHADES.lit, tone = c => colour && kind === "lit" ? FloorLamps.tintGlow(c, colour) : c, RAMP = S.ramp.map(hex).map(tone), glow = tone(hex(S.glow)), inner = tone(hex(S.inner)), yt = yb - H, ry = Math.max(2, Math.round(rb / 3));
    for (let i = -rb; i <= rb; i++) {
        const ai = Math.abs(i), bottom = yb + Math.round(ry * Math.sqrt(1 - (i * i) / (rb * rb)));
        const top = ai <= rt ? yt - Math.round(Math.sqrt(1 - (i * i) / (rt * rt))) : Math.round(yt + (ai - rt) / (rb - rt) * (yb - yt));
        for (let Y = top; Y <= bottom; Y++) {
            const across = (i + rb) / (2 * rb), down = (Y - top) / Math.max(1, bottom - top);
            const form = Math.abs(across - .38) * 6.2 + (1 - down) * 1.6 + ((i + 40) % 2 ? .45 : 0);
            b.set(cx + i, Y, RAMP[Math.max(0, Math.min(6, Math.round(form)))]);
        }
        b.set(cx + i, top - 1, C.k); b.set(cx + i, bottom + 1, C.k);
        b.set(cx + i, bottom, i < 1 ? C.b4 : i < 4 ? C.b3 : C.b2);           // the brass trim along the bottom edge
    }
    for (let Y = yt; Y <= yb; Y++) { const r = Math.round(rt + (rb - rt) * (Y - yt) / (yb - yt)) + 1; b.set(cx - r, Y, C.k); b.set(cx + r, Y, C.k); }
    /* the open top, with the bulb's glow inside */
    for (let i = -rt + 1; i <= rt - 1; i++) { b.set(cx + i, yt - (Math.abs(i) < rt - 1 ? 1 : 0), Math.abs(i) < 2 ? glow : inner); if (Math.abs(i) < rt - 1) b.set(cx + i, yt, Math.abs(i) < 2 ? glow : inner); }
}
function lamp(w, x, y, o) {
    /* A small brass wall light that stands out from the wall: an oval plate flat on the wall, a swan-neck arm
       leaving it square to the wall, a turned cup, and a round pleated shade seen from above, lit from inside.
       Every brass part is built as a shape first and then outlined, so its black line never breaks. */
    o = o || {};
    const b = w.b, h0 = w.lampH === undefined ? 66 : w.lampH, at = (u, h) => o.mapY ? w.WY(x, y, u, h0 + h) : w.WX(x, y, u, h0 + h);
    const A = at(0, 0), out = o.mapY ? 1 : -1, dead = !!o.dead;      // out: straight out from the wall, on screen
    /* his picture, if there is one */
    const drawnArt = !o.drawn && FloorLamps.sconce(out, !!w.lightsOff || dead, o.colour);
    if (drawnArt) {
        for (const [dx, dy, c, glass] of drawnArt) {
            const X = A[0] + dx, Y = A[1] + dy; b.set(X, Y, c);
            if (X >= 0 && Y >= 0 && X < b.w && Y < b.h) { const v = ((c[0] << 16) | (c[1] << 8) | c[2]) + 1; if (w.keep) w.keep[Y * b.w + X] = v; if (glass && w.glowing) w.glowing[Y * b.w + X] = v; }
        }
        const pa = o.mapY ? w.WY(x, y, 0, h0 + 4) : w.WX(x, y, 0, h0 + 4);
        w.lamps.push({ x: pa[0], y: pa[1], dead, weak: !!o.weak, tx: x, ty: y, i: (w.lamps || []).length, colour: o.colour });
        return;
    }
    const solid = (cells, colour) => {
        const seen = new Set(cells.map(q => q[0] + "," + q[1]));
        for (const [X, Y] of cells) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!seen.has((X + dx) + "," + (Y + dy))) b.set(X + dx, Y + dy, C.k);
        for (const q of cells) b.set(q[0], q[1], colour(q[0], q[1]));
    };
    /* the plate, on the wall */
    const plate = [];
    for (let u = -2; u <= 2; u++) for (let h = -5; h <= 3; h++) if ((u * u) / 6.25 + ((h + 1) * (h + 1)) / 20.25 <= 1) { const P = at(u, h); plate.push([P[0], P[1], u, h]); }
    solid(plate.map(q => [q[0], q[1]]), (X, Y) => { const q = plate.find(p => p[0] === X && p[1] === Y), lit = q[2] * out < 0 ? 0 : 1; return q[3] >= 2 ? C.b4 : q[3] <= -4 ? C.b1 : lit ? C.b3 : C.b2; });
    /* the arm: a curve out from the plate, down a little, then up into the cup */
    const REACH = 11, P0 = [0, -1], P1 = [out * 7, 10], P2 = [out * REACH, -2], arm = new Map();
    for (let t = 0; t <= 1.0001; t += .02) {
        const mt = 1 - t, X = A[0] + Math.round(mt * mt * P0[0] + 2 * mt * t * P1[0] + t * t * P2[0]), Y = A[1] + Math.round(mt * mt * P0[1] + 2 * mt * t * P1[1] + t * t * P2[1]);
        arm.set(X + "," + Y, [X, Y]);
    }
    const armCells = [...arm.values()], topOf = new Map(); for (const [X, Y] of armCells) if (!topOf.has(X) || Y < topOf.get(X)) topOf.set(X, Y);
    solid(armCells, (X, Y) => (X - A[0]) * out < 4 ? C.b2 : C.b3);
    const cx = A[0] + P2[0], cup = A[1] + P2[1];
    /* the cup and collar under the shade */
    const cupCells = []; for (let i = -2; i <= 2; i++) for (let j = 0; j <= 1; j++) if (Math.abs(i) < 2 || j === 0) cupCells.push([cx + i, cup - 1 + j]);
    solid(cupCells, (X) => X < cx ? C.b4 : X === cx ? C.b3 : C.b1);
    pleatedShade(b, cx, cup - 4, 8, 6, 4, dead ? "dead" : w.lightsOff ? "off" : "lit", o.colour);
    const p = o.mapY ? w.WY(x, y, 0, h0 + 4) : w.WX(x, y, 0, h0 + 4);
    w.lamps.push({ x: p[0], y: p[1], dead, weak: !!o.weak, tx: x, ty: y, i: (w.lamps || []).length, colour: o.colour });
}

/* the pillar made taller: its shaft row repeated, so the cap and the plinth keep their size */
const stretchedMemo = new Map();
function stretched(part, by) {
    const key = part + "|" + by; let m = stretchedMemo.get(key); if (m) return m;
    const im = piece(part), SHAFT = 30, h = im.h + by, rgba = Buffer.alloc(im.w * h * 4);
    for (let y = 0; y < h; y++) { const from = y <= SHAFT ? y : y <= SHAFT + by ? SHAFT : y - by; im.rgba.copy(rgba, y * im.w * 4, from * im.w * 4, (from + 1) * im.w * 4); }
    m = { w: im.w, h, rgba }; stretchedMemo.set(key, m); return m;
}
function furni(w, name, tx, ty, o) {
    /* standard placement: loc = the tile's left corner */
    o = o || {};
    if (o.layer === undefined && ty < 0 && w.inRecess) { }
    const a = w.S(tx, ty);
    const loc = [a[0] - 16, a[1] + 8];
    (ty < 0 && !w.noRecess ? (w.recess = w.recess || []) : w.sprites).push({ depth: tx + ty + (o.dz || 0), ftx: tx, fty: ty, draw: () => {
        for (const part of [].concat(name)) {
            const im = o.stretch ? stretched(part, o.stretch) : piece(part);
            const reg = REG[part] || REG[String(part).replace(/^h2_/, "")] || [0, 0];      // a Hallway II sprite sits where its original does
            const x0 = o.flip ? loc[0] + 32 + reg[0] - im.w : loc[0] - reg[0];
            const X0 = x0 + (o.ox || 0), Y0 = loc[1] - reg[1] + (o.oy || 0) - (o.stretch || 0);
            w.b.blit(im, X0, Y0, { flip: o.flip });
            /* a piece that keeps its own colours on every floor: note what it painted, so the recolouring leaves it */
            if (o.keepColour && w.keep) for (let j = 0; j < im.h; j++) for (let i = 0; i < im.w; i++) {
                if (im.rgba[(j * im.w + i) * 4 + 3] < 128) continue;
                const X = X0 + (o.flip ? im.w - 1 - i : i), Y = Y0 + j; if (X < 0 || Y < 0 || X >= w.b.w || Y >= w.b.h) continue;
                const p = (Y * w.b.w + X) * 4;
                /* tint: a part of it that takes the floor's colour after all, like a sofa's cushions */
                const t = o.tint && o.tint([w.b.d[p], w.b.d[p + 1], w.b.d[p + 2]], part, i, j);
                if (t) { w.b.d[p] = t[0]; w.b.d[p + 1] = t[1]; w.b.d[p + 2] = t[2]; }
                w.keep[Y * w.b.w + X] = ((w.b.d[p] << 16) | (w.b.d[p + 1] << 8) | w.b.d[p + 2]) + 1;
            }
        }
    }});
}
const REGS = JSON.parse(fs.readFileSync(S + "/regs.json", "utf8"));
const REG = REGS.hall;

function avatar(w, who, tx, ty, dir, row) {
    w.sprites.push({ depth: tx + ty + .5, draw: () => {
        const a = w.S(tx, ty);
        const sheet = load(R + "assets/img/standins/" + who + "-s.png");
        const cw = 33, ch = 56, cx = dir * cw, cy = row * ch;
        const x0 = a[0] - 16, y0 = a[1] + 8 - (ch - 6);
        /* a soft pixel shadow */
        for (let j = -3; j <= 3; j++) for (let i = -9; i <= 9; i++) if (i * i / 81 + j * j / 9 < 1) {
            const X = a[0] + i, Y = a[1] + 8 + j;
            if ((X + Y) % 2 === 0) { const k = w.b.get(X, Y); w.b.set(X, Y, k.map(v => v * .55)); }
        }
        for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
            const s = ((cy + j) * sheet.w + cx + i) * 4;
            if (sheet.rgba[s + 3] < 128) continue;
            w.b.set(x0 + i, y0 + j, [sheet.rgba[s], sheet.rgba[s + 1], sheet.rgba[s + 2]]);
        }
    }});
    w.avatarAt = { who, tx, ty, dir, row };
}

function booth(w, tx, ty) {
    /* TELEPORT. Custom: a tall panelled cabinet with a lit arched door, on one tile. */
    (ty < 0 ? (w.recess = w.recess || []) : w.sprites).push({ depth: tx + ty + .9, draw: () => {
        const b = w.b, H = 72;
        const a = w.S(tx, ty);            // apex
        const left = [a[0] - 16, a[1] + 8], bottom = [a[0], a[1] + 16], right = [a[0] + 16, a[1] + 8];
        const set = (x, y, c) => b.set(x, y, c);
        /* the +y face: from left corner to bottom corner (u 0..16), the door */
        for (let u = 0; u < 16; u++) for (let h = 0; h < H; h++) {
            const x = left[0] + u, y = left[1] + Math.floor(u / 2) - h;
            let c = C.d4;
            if (u === 0 || h === H - 1 || h === 0) c = C.k;
            else if (u === 15) c = C.d6;
            else if (h >= H - 5) c = h === H - 2 ? C.d7 : C.d5;
            else if (h <= 4) c = h === 4 ? C.b4 : C.b2;
            else {
                /* arched window */
                const cu = 7.5, half = 5.5, top = H - 12, spring = top - 5;
                const du = Math.abs(u - cu);
                const inside = u >= 2 && u <= 13 && h >= 8 && (h <= spring || ((u - cu) * (u - cu)) / (half * half) + ((h - spring) * (h - spring)) / 25 <= 1);
                if (inside) {
                    const shine = (h + u * 2) % 19 < 3;
                    c = shine ? hex("e6fbff") : ((h >> 2) + (u >> 1)) % 2 ? hex("6fd8e8") : hex("49b6d8");
                    if (u === 2 || du > half - .9) c = C.b4;
                } else c = (u + h) % 5 === 0 ? C.d3 : C.d4;
            }
            set(x, y, c);
        }
        /* the +x face: from bottom corner to right corner, plain panels */
        for (let u = 0; u < 17; u++) for (let h = 0; h < H; h++) {
            const x = bottom[0] + u, y = bottom[1] - Math.floor(u / 2) - h;
            let c = C.d2;
            if (u === 16 || h === H - 1 || h === 0) c = C.k;
            else if (u === 0) c = C.d3;
            else if (h >= H - 5) c = h === H - 2 ? C.d5 : C.d3;
            else if (h <= 4) c = h === 4 ? C.b2 : C.b1;
            else if (u >= 3 && u <= 13 && h >= 10 && h <= H - 11) c = (u === 3 || h === H - 11) ? C.d1 : (u === 13 || h === 10) ? C.d3 : C.d2;
            else c = C.d2;
            set(x, y, c);
        }
        /* the lid */
        for (let i = -16; i <= 16; i++) { const hh = 8 - Math.ceil(Math.abs(i) / 2); for (let j = -hh; j <= hh; j++) {
            const x = a[0] + i, y = a[1] + 8 + j - H;
            set(x, y, Math.abs(j) === hh ? C.k : (i < 0 ? C.d7 : C.d6));
        } }
        /* a small lit lantern on top */
        for (let j = 0; j < 7; j++) for (let i = -2; i <= 2; i++) set(a[0] + i, a[1] + 6 - H - j, (j === 6 || j === 0 || Math.abs(i) === 2) ? C.k : hex("8fe8f6"));
    }});
    const p = w.S(tx, ty);
    w.lamps.push({ x: p[0], y: p[1] - 20, cyan: true, tx, ty });
}

function nearFrame(w, x, o) {
    /* A near-side doorway stands on the slab's near edge. We see its OUTER face, so
       the sign reads the right way round; a heavy frame with a pediment, and a
       step down into the dark. Between its posts you see the hall behind. */
    o = o || {};
    const y = w.cfg.W, DW = 32, DH = 66;
    w.sprites.push({ depth: x + y + 1.1, draw: () => {
        const b = w.b;
        for (const pu of [-7, DW]) for (let u = 0; u < 7; u++) for (let h = -13; h < DH + 2; h++) {
            const P = w.WX(x, y, pu + u, h);
            let c = u === 0 || u === 6 ? C.k : u === 1 ? C.d6 : u === 5 ? C.d2 : (u === 3 ? C.d5 : C.d4);
            if (h <= 0) c = (h === -13 || u === 0 || u === 6) ? C.k : (h >= -1 ? C.k : C.d2);
            if (h > 0 && h <= 7 && u > 0 && u < 6) c = h === 7 ? C.b4 : h === 1 ? C.b1 : C.b2;
            b.set(P[0], P[1], c);
        }
        /* the lintel */
        for (let u = -7; u < DW + 7; u++) for (let h = DH; h < DH + 17; h++) {
            const P = w.WX(x, y, u, h);
            let c = (u % 3 === 0) ? C.d3 : C.d4;
            if (h === DH || h === DH + 16 || u === -7 || u === DW + 6) c = C.k;
            else if (h === DH + 15) c = C.d7;
            else if (h === DH + 14) c = C.d5;
            else if (h === DH + 1) c = C.d1;
            else if (h === DH + 13) c = C.d2;
            b.set(P[0], P[1], c);
        }
        /* the sill, and the dark step under it */
        for (let u = 0; u < DW; u++) for (let d = -13; d <= 1; d++) {
            const P = w.WX(x, y, u, d);
            b.set(P[0], P[1], d === 1 ? C.b4 : d === 0 ? C.b2 : d === -1 ? C.k : d === -13 ? C.k : hex("120806"));
        }
    }});
    w.post.push({ kind: "signX", x: x + 1, y, h: DH + 22, name: o.name, near: true, hover: o.hover });
}

function rail(w, x0, x1) {
    /* a low panelled wall along the near edge, in the client's low-wall colours */
    if (x1 <= x0) return;
    const y = w.cfg.W, H = 15;
    w.sprites.push({ depth: x0 + y + 1, draw: () => {
        const b = w.b, px = (x1 - x0) * 16;
        for (let u = 0; u <= px; u++) for (let h = -13; h <= H; h++) {
            const P = w.WX(x0, y, u, h);
            let c = (u % 4 === 0) ? C.d2 : (u % 4 === 1 ? C.d4 : C.d3);
            if (h === H) c = C.k; else if (h === H - 1) c = C.d7; else if (h === H - 2) c = C.d5; else if (h === H - 3) c = C.k;
            if (h <= 0) c = (h === -13) ? C.k : (h <= -1 ? ((u % 4 === 0) ? C.d1 : C.d2) : C.k);
            b.set(P[0], P[1], c);
        }
        for (let h = -13; h <= H; h++) { const P = w.WX(x0, y, px, h); b.set(P[0] + 1, P[1], C.k); const Q = w.WX(x0, y, 0, h); b.set(Q[0] - 1, Q[1], C.k); }
    }});
}

function wrap(name, max) {
    const lines = []; let cur = "";
    for (const word of name.split(" ")) {
        if (cur && (cur + " " + word).length > max) { lines.push(cur); cur = word; }
        else cur = cur ? cur + " " + word : word;
    }
    if (cur) lines.push(cur);
    return lines;
}

/* the sign: a sheared plate, its letters stepping down with it but kept upright */
function signX(buf, w, s, sc, oxy) {
    const fine = sc === 2;
    const lines = wrap(s.name, s.max || (fine ? 24 : 18));
    const measure = t => fine ? textW(t, "vb") + 1 : t.length * 4 - 1;
    const tw = Math.max(...lines.map(measure));
    const pad = fine ? 7 : 4, lh = fine ? 11 : 6, PH = lines.length * lh + (fine ? 8 : 4);
    const PW = tw + pad * 2;
    const p0 = w.S(s.x, s.y);
    const sh = s.alongY ? -1 : 1;
    const base = oxy(p0[0], p0[1]);
    const cx = base[0], cy = base[1] - s.h * sc;
    const ink = s.hover ? hex("ffe7a8") : C.b4;
    const bg = s.hover ? hex("4a1c0a") : C.plate;
    /* plate, centred on cx */
    for (let u = 0; u < PW; u++) for (let v = 0; v < PH; v++) {
        const X = cx - (PW >> 1) + u, Y = cy + sh * Math.floor((u - (PW >> 1)) / 2) - v;
        let c = bg;
        const edge = u === 0 || u === PW - 1 || v === 0 || v === PH - 1;
        const rim = u === 1 || u === PW - 2 || v === 1 || v === PH - 2;
        if (edge) c = C.k; else if (fine && rim) c = (v === PH - 2 || u === 1) ? C.b4 : C.b1; else if (!fine && v === PH - 2) c = C.b2;
        buf.set(X, Y, c);
    }
    /* letters */
    lines.forEach((ln, li) => {
        const lw = measure(ln);
        let u = (PW >> 1) - (lw >> 1) - (PW >> 1);
        const topV = PH - (fine ? 5 : 3) - li * lh;
        for (const ch of ln) {
            const Y0 = cy + sh * Math.floor(u / 2) - topV;
            if (fine) {
                const g = VOL.vb[ch] || VOL.vb[" "];
                g.rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] === "1") buf.set(cx + u + i - 1, Y0 + j - 3, ink); });
                u += g.w;
            } else {
                const g = F3[ch] || F3[" "];
                for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) if (g[j * 3 + i] === "1") buf.set(cx + u + i, Y0 + j, ink);
                u += 4;
            }
        }
    });
}

function drawSprites(w) { w.sprites.sort((a, b) => a.depth - b.depth).forEach(s => s.draw()); }
function drawPost(w) { for (const s of w.post) if (s.kind === "signX") signX(w.b, w, s, 1, (x, y) => [x, y]); }

/* ---------- lighting moods ---------- */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
function lightPass(w, mood, cam) {
    const b = w.b;
    const M = MOODS[mood];
    if (!M) return;
    const lamps = w.lamps.filter(l => !l.dead);
    /* lamp grid for speed */
    const grid = new Map(), G = 256;
    for (const l of lamps) { const k = (l.x / G | 0) + "," + (l.y / G | 0); (grid.get(k) || grid.set(k, []).get(k)).push(l); }
    const camS = cam ? w.S(cam[0], cam[1]) : null;
    for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
        const p = (y * b.w + x) * 4;
        let r = b.d[p], g = b.d[p + 1], bl = b.d[p + 2];
        if (r < 12 && g < 11 && bl < 14) continue;     // the void stays
        let L = M.ambient, warm = 0, cy = 0;
        const gx = x / G | 0, gy = y / G | 0;
        for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) {
            const list = grid.get((gx + c) + "," + (gy + a)); if (!list) continue;
            for (const l of list) {
                const dx = (x - l.x), dy = (y - l.y - 30) * 1.7;
                const d = Math.sqrt(dx * dx + dy * dy) / (M.radius * (l.weak ? .55 : 1));
                if (d < 1) {
                    const f = (1 - d) * (1 - d);
                    if (l.cyan) cy += f * .9; else { L += f * M.power * (l.weak ? .6 : 1); warm += f; }
                }
            }
        }
        if (cam && M.fadeFrom) {
            /* the hall swallows itself the further it runs from where you stand */
            const fx = ((x - w.ox) + 2 * (y - w.oy)) / 32;
            const dd = Math.abs(fx - cam[0]);
            if (dd > M.fadeFrom) L *= Math.max(0, 1 - (dd - M.fadeFrom) / M.fadeLen);
        }
        if (camS && M.own) {
            const dx = x - camS[0], dy = (y - camS[1] + 8) * 1.8;
            const d = Math.sqrt(dx * dx + dy * dy) / M.ownR;
            if (d < 1) L += (1 - d) * M.own;
        }
        /* colour grade */
        let [gr, gg, gb] = M.grade;
        if (M.sallow) {
            const lum = r * .3 + g * .59 + bl * .11;
            r = r + (lum - r) * M.sallow; g = g + (lum - g) * M.sallow; bl = bl + (lum - bl) * M.sallow;
        }
        /* quantise the light with an ordered dither so it stays pixel art */
        const n = M.steps, t = BAYER[(y & 3) * 4 + (x & 3)] / 16;
        const q = Math.floor(L * n + t + 1e-6) / n;
        const qw = Math.floor(Math.min(1, warm) * n + t) / n;
        const qc = Math.floor(Math.min(1, cy) * n + t) / n;
        const mix = 1 - Math.min(1, qw * 1.0);
        const R0 = r * q * (gr * mix + (1.12) * (1 - mix)) + qc * 10;
        const G0 = g * q * (gg * mix + (0.98) * (1 - mix)) + qc * 46;
        const B0 = bl * q * (gb * mix + (0.74) * (1 - mix)) + qc * 58;
        b.d[p] = Math.min(255, R0); b.d[p + 1] = Math.min(255, G0); b.d[p + 2] = Math.min(255, B0);
    }
}
const MOODS = {
    lit: null,
    afterhours: { ambient: .5, power: .95, radius: 165, steps: 6, grade: [.8, .84, 1.1], fadeFrom: 20, fadeLen: 26, own: .5, ownR: 120 },
    forgotten: { ambient: .8, power: .25, radius: 120, steps: 5, grade: [1.0, .96, .66], sallow: .42, fadeFrom: 26, fadeLen: 30 }
};

/* grime for the Forgotten Floor: blotches on carpet and wall, in pixel blocks */
function grime(w, seed) {
    const b = w.b; let s = seed || 7;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const blots = [];
    for (let i = 0; i < w.cfg.L * .42; i++) blots.push({ x: rnd() * w.cfg.L, y: rnd() * w.cfg.W, r: 14 + rnd() * 26 });
    for (const bl of blots) {
        const a = w.S(bl.x, bl.y);
        for (let j = -bl.r; j <= bl.r; j++) for (let i = -bl.r * 2; i <= bl.r * 2; i++) {
            const X = Math.round(a[0] + i), Y = Math.round(a[1] + j);
            if (X < 0 || Y < 0 || X >= b.w || Y >= b.h || !w.floorMask[Y * b.w + X]) continue;
            const d = (i * i) / (4 * bl.r * bl.r) + (j * j) / (bl.r * bl.r);
            const n = BAYER[(Y & 3) * 4 + (X & 3)] / 16;
            if (d + n * .5 < .85) { const k = b.get(X, Y); b.set(X, Y, [k[0] * .8, k[1] * .78, k[2] * .62]); }
        }
    }
}

/* ---------- a whole hallway ---------- */
function clean(n) { return n.replace(/[^\x20-\x7e]/g, "").replace(/\*/g, "").replace(/\[|\]/g, "").trim().replace(/\s+/g, " "); }
function names() {
    const raw = fs.readFileSync(R + "tools/.cache/maze-list.txt", "utf8").split(/\r?\n/).filter(Boolean).map(l => clean(l.split("\t")[1]).toUpperCase());
    return raw.sort((a, c) => a.replace(/[^A-Z0-9]/g, "").localeCompare(c.replace(/[^A-Z0-9]/g, "")));
}

function build(cfg) {
    /* cfg: layout "both" | "cross" | "far"; mood; avatar placement */
    const list = names();
    const BAY = 6, W = cfg.W || 12;
    let L, cross = [], A = 0, CL = 0, far = [], near = [], tele = [];
    const openIdx = cfg.open;
    if (cfg.layout === "far") {
        /* every door on the far wall, a booth bay every 10 doors */
        let x = 6, n = 0;
        for (const nm of list) {
            far.push({ x, name: nm }); x += BAY; n++;
            if (n % 10 === 0 && n < list.length) { tele.push({ x: x + 2, y: 0 }); x += BAY; }
        }
        L = x + 4;
    } else if (cfg.layout === "both") {
        let x = 6, i = 0, n = 0;
        while (i < list.length) {
            far.push({ x, name: list[i++] });
            if (i < list.length) near.push({ x, name: list[i++] });
            x += BAY; n++;
            if (n % 7 === 0) { tele.push({ x: x + 2, y: 0 }); x += BAY; }
        }
        L = x + 4;
    } else {
        /* crossings every 5 pairs */
        A = 7; CL = 16;
        let x = 6, i = 0, n = 0;
        while (i < list.length) {
            far.push({ x, name: list[i++] });
            if (i < list.length) near.push({ x, name: list[i++] });
            x += BAY; n++;
            if (n % 5 === 0 && i < list.length) { cross.push(x); x += CL + 2; }
        }
        L = x + 4;
    }
    const w = new World({ L, W, A, C: CL, cross, void: cfg.void });
    w.far = far; w.near = near; w.L = L; w.cross = cross; w.tele = tele;

    /* ---- what stands in the hall, gathered first so each layer can be drawn in turn ---- */
    tele.forEach(t => {
        booth(w, t.x, t.y);
        w.post.push({ kind: "signX", x: t.x + .5, y: 0, h: 80, name: "TELEPORT" });
    });
    cross.forEach(c => {
        booth(w, c + 7, -A); booth(w, c + 9, -A);
        (w.recessPost = w.recessPost || []).push({ kind: "signX", x: c + 8.5, y: -A, h: 80, name: "TELEPORTS" });
    });
    const sofaRow = (x, y) => { furni(w, ["hw_sofa3_a_0_2_0", "hw_sofa3_b_0_2_0"], x, y, { flip: true }); furni(w, "hw_sofa2_a_0_2_0", x + 1, y, { flip: true }); furni(w, "hw_sofa1_a_0_2_0", x + 2, y, { flip: true }); };
    if (cfg.dress !== false) {
        far.forEach((d, i) => {
            if (i % 4 === 1) furni(w, "hw_plant_a_0_0_0", d.x + 3, 0);
            if (i % 4 === 3) furni(w, "hw_ero1_a_0_0_0", d.x + 3, 0);
        });
        cross.forEach(c => {
            sofaRow(c + 2, -A); sofaRow(c + 11, -A);
            furni(w, "hw_plant_a_0_0_0", c + 1, -A);
            furni(w, "hw_plant_a_0_0_0", c + 14, -A);
            furni(w, "hw_statue_a_0_0_0", c + 1, W + A - 2);
            furni(w, "hw_statue_a_0_0_0", c + 14, W + A - 2);
        });
    }

    /* near side: doorways and a low wall between them, broken at the crossings */
    {
        const stops = [...near.map(d => [d.x - 1, d.x + 3]), ...cross.map(c => [c, c + CL])].sort((p, q) => p[0] - q[0]);
        if (cfg.layout !== "far" || true) {
            let last = 0;
            for (const st of stops) { rail(w, last, st[0]); last = st[1]; }
            rail(w, last, L);
        }
        near.forEach(d => nearFrame(w, d.x, { name: d.name }));
    }
    if (cfg.avatar && !cfg.noActor) avatar(w, cfg.avatar.who || "m1", cfg.avatar.x, cfg.avatar.y, cfg.avatar.dir, cfg.avatar.row);

    /* ---- recess: its walls, floor and furniture all sit behind the long wall ---- */
    for (const c of cross) {
        wallRunX(w, c, c + CL, -A);
        wallRunY(w, c, -A, 0);
        lamp(w, c + 5, -A, { dead: !!cfg.deadEvery }); lamp(w, c + 11, -A);
    }
    floorPass(w, (X, Y) => Y < 0);
    (w.recess || []).sort((a, c) => a.depth - c.depth).forEach(s => s.draw());
    if (!cfg.noPost) (w.recessPost || []).forEach(s => signX(w.b, w, s, 1, (x, y) => [x, y]));

    /* ---- the long wall ---- */
    let from = 0;
    for (const c of [...cross, L]) { wallRunX(w, from, c, 0); from = c + CL; }
    wallRunY(w, 0, 0, W);
    door(w, 0, Math.floor(W / 2) + 1, { mapY: true, name: "BACK TO THE ARCHIVE" });

    far.forEach((d, i) => {
        door(w, d.x, 0, { name: d.name, open: openIdx === i, hover: cfg.hover === i, pal: cfg.pal });
        const dead = cfg.deadEvery && ((i * 7 + 3) % cfg.deadEvery === 0);
        lamp(w, d.x - 1, 0, { dead: !!dead, weak: !!(cfg.deadEvery && (i * 5) % 4 === 0) });
    });
    floorPass(w, (X, Y) => Y >= 0);
    edgePass(w);
    mats(w);
    if (cfg.grime) grime(w);
    if (cfg.hiliter) { const a = w.S(cfg.hiliter[0], cfg.hiliter[1]); w.b.blit(piece("hiliter_pub"), a[0] - 16, a[1]); }
    drawSprites(w);
    lightPass(w, cfg.mood || "lit", cfg.cam);
    if (!cfg.noPost) drawPost(w);
    return w;
}

function view(w, cx, cy, vw, vh) {
    const c = w.S(cx, cy);
    return w.b.crop(c[0] - (vw >> 1), c[1] - (vh >> 1), vw, vh);
}

module.exports = { pleatedShade, Buf, World, build, view, text, textW, hex, names, piece, load, signX, S, R, C, wrap, door, lamp, furni, wallRunX, wallRunY, modPx, acrossMap, BAYER, REG, clean, F3, VOL };

} };
MODULES["hw2.js"] = { dir: "/site/tools/hallway-editor/render", run: function (module, exports, require, __dirname) {
/* Second pass: the hallway as stacked floors filling the page. Doors only on the
   two walls you can see. Each floor is rendered on its own, recoloured and lit on
   its own, then laid over the floor above it. */
const fs = require("fs");
const H = require("./hw.js");
const { Buf, hex, piece, load, C, modPx, acrossMap, BAYER } = H;
const { readPng } = require(H.R + "tools/png-decode.js");
const AVD = H.S + "/av/", TELE = H.S + "/tele/hh_furni_special_50/";
const VOID = [7, 6, 10];
H.names2 = () => fs.readFileSync(H.R + "tools/.cache/maze-list.txt", "utf8").split(/\r?\n/).filter(Boolean).map(l => H.clean(l.split("\t")[1])).sort((a, c) => a.replace(/[^A-Za-z0-9]/g, "").toLowerCase().localeCompare(c.replace(/[^A-Za-z0-9]/g, "").toLowerCase()));

/* ---- real client teleports ---- */
const TREG = JSON.parse(fs.readFileSync(H.S + "/regs.json", "utf8")).tele;
function teleport(w, kind, tx, ty, o) {
    /* The Imperial Teleport, s_doorD. Direction 4 faces +y; flipped, it faces +x for the other wall. */
    o = o || {};
    w.sprites.push({ depth: tx + ty + .9, draw: () => {
        const a = w.S(tx, ty), loc = [a[0] - 16, a[1] + 8];
        const parts = o.open ? ["c", "b", "a"] : ["b"];
        for (const p of parts) {
            const n = `s_${kind}_${p}_0_1_1_4_${o.open ? 1 : 0}`;
            const im = load(TELE + n + ".png"), reg = TREG[n];
            const x0 = o.flip ? loc[0] + 32 + reg[0] - im.w : loc[0] - reg[0];
            w.b.blit(im, x0, loc[1] - reg[1], { flip: o.flip });
        }
    }});
    const p = w.S(tx, ty);
    w.lamps.push({ x: p[0], y: p[1] - 30, tele: true });
}

/* ---- tiles drawn directly, so a floor or a step can sit at any height ---- */
const straight = piece("floor_mat_straight"), crossPc = piece("floor_mat_middle_crossroad"), plain = piece("floor_plain_tiles");
const m4 = v => ((v % 4) + 4) % 4;
function tile(w, X, Y, sample, lift) {
    const a = w.S(X, Y);
    for (let dy = 0; dy < 16; dy++) {
        const half = dy < 8 ? dy * 2 + 2 : (15 - dy) * 2 + 2;
        for (let dx = -half; dx <= half; dx++) {
            const c = sample(dx, dy);
            if (c) w.b.set(a[0] + dx, a[1] + dy - (lift || 0), c);
        }
    }
}
function floorSample(w, X, Y) {
    const W = w.W, plainS = (dx, dy) => modPx(plain, false, 2 + m4(X), 2 + m4(Y), dx, dy);
    const runX = my => my === null ? plainS : (dx, dy) => modPx(straight, true, 2 + m4(X), my, dx, dy);
    const runY = my => my === null ? plainS : (dx, dy) => modPx(straight, false, my, 2 + m4(Y), dx, dy);
    if (w.chevron && X < W && Y < W) {
        const ma = X - (W - 4) / 2 - 1, mb = Y - (W - 4) / 2 - 1;
        if (ma >= 0 && ma < 4 && mb >= 0 && mb < 4) return (dx, dy) => modPx(crossPc, false, 2 + ma, 2 + mb, dx, dy);
        const a = Math.min(X, Y);
        const my = a < 2 ? null : a < 5 ? a - 2 : 4;
        return X <= Y ? runY(my) : runX(my);
    }
    if (w.chevron && Y >= W) return runY(acrossMap(X, W));
    return runX(acrossMap(Y, W));
}

/* ---- stairs: a flight rising 16px a tile, carpet running up it, brass on every nosing ---- */
const RISE = 16;
function stairsX(w, a) {
    /* on the wing along x: climbs toward -y, from y=7 up to the floor above at y=0 */
    const WD = 6, N = 7, b = w.b;
    for (let Y = 0; Y < N; Y++) {
        const e = (N - Y) * RISE;
        for (let i = 0; i < WD; i++) tile(w, a + i, Y, (dx, dy) => modPx(straight, false, i + 1, 2 + m4(Y), dx, dy), e);
        /* the riser under this step's front edge */
        for (let u = 0; u < WD * 16; u++) for (let h = 0; h < RISE; h++) {
            const P = w.WX(a, Y + 1, u, e - h);
            const inRun = u >= 16 && u < WD * 16 - 16;
            let c = inRun ? ((u & 1) ? hex("510000") : hex("730000")) : ((u >> 1) % 4 === 0 ? C.d2 : C.d3);
            if (h === 0) c = C.b4; else if (h === 1) c = C.b2; else if (h === 2 || h === RISE - 1) c = C.k;
            b.set(P[0], P[1], c);
        }
    }
    /* the visible side of the flight, and a rail along each side */
    for (let v = 0; v <= N * 16; v++) {
        const top = Math.ceil(v / 16) * RISE;
        for (let h = 0; h <= top; h++) {
            const P = w.WY(a + WD, N, v, h);
            let c = (v >> 1) % 5 === 0 ? C.d2 : C.d3;
            if (h === top) c = C.k; else if (h === top - 1) c = C.d6; else if (h === 0) c = C.k;
            b.set(P[0], P[1], c);
        }
    }
    for (const side of [0, WD]) for (let v = 0; v <= N * 16; v++) {
        const hh = Math.round(v) + 16;
        const P = w.WY(a + side, N, v, hh);
        b.set(P[0], P[1], C.k); b.set(P[0], P[1] + 1, C.b4); b.set(P[0], P[1] + 2, C.b2); b.set(P[0], P[1] + 3, C.k);
        if (v % 16 === 8) for (let h = 0; h < 15; h++) { const Q = w.WY(a + side, N, v, hh - 3 - h); b.set(Q[0], Q[1], C.b1); b.set(Q[0] + 1, Q[1], C.k); }
    }
}
function stairsY(w, a) {
    /* on the wing along y: climbs toward -x, from x=7 up to the floor above at x=0 */
    const WD = 6, N = 7, b = w.b;
    for (let X = 0; X < N; X++) {
        const e = (N - X) * RISE;
        for (let i = 0; i < WD; i++) tile(w, X, a + i, (dx, dy) => modPx(straight, true, 2 + m4(X), i + 1, dx, dy), e);
        for (let u = 0; u < WD * 16; u++) for (let h = 0; h < RISE; h++) {
            const P = w.WY(X + 1, a + WD, u, e - h);
            const inRun = u >= 16 && u < WD * 16 - 16;
            let c = inRun ? ((u & 1) ? hex("510000") : hex("730000")) : ((u >> 1) % 4 === 0 ? C.d2 : C.d3);
            if (h === 0) c = C.b4; else if (h === 1) c = C.b2; else if (h === 2 || h === RISE - 1) c = C.k;
            b.set(P[0], P[1], c);
        }
    }
    for (let v = 0; v <= N * 16; v++) {
        const top = Math.ceil(v / 16) * RISE;
        for (let h = 0; h <= top; h++) {
            const P = w.WX(N, a + WD, -v, h);
            const fix = [P[0], w.S(N, a + WD)[1] + Math.floor(-v / -2) * -1 - h];
            let c = (v >> 1) % 5 === 0 ? C.d1 : C.d2;
            if (h === top) c = C.k; else if (h === top - 1) c = C.d5; else if (h === 0) c = C.k;
            b.set(fix[0], fix[1], c);
        }
    }
    for (const side of [0, WD]) for (let v = 0; v <= N * 16; v++) {
        const hh = v + 16, base = w.S(N, a + side);
        const x = base[0] - v, y = base[1] - Math.floor(v / 2) - hh;
        b.set(x, y, C.k); b.set(x, y + 1, C.b4); b.set(x, y + 2, C.b2); b.set(x, y + 3, C.k);
        if (v % 16 === 8) for (let h = 0; h < 15; h++) { b.set(x, y + 3 + h, C.b1); b.set(x + 1, y + 3 + h, C.k); }
    }
}

/* ---- low walls along the near edges ---- */
function railX(w, x0, x1, y) {
    if (x1 <= x0) return;
    const R = 15, px = (x1 - x0) * 16;
    for (let u = 0; u <= px; u++) for (let h = 0; h <= R; h++) {
        const P = w.WX(x0, y, u, h);
        let c = (u % 4 === 0) ? C.d2 : (u % 4 === 1 ? C.d4 : C.d3);
        if (h === R) c = C.k; else if (h === R - 1) c = C.d7; else if (h === R - 2) c = C.d5; else if (h === R - 3) c = C.k;
        w.b.set(P[0], P[1], c);
    }
}
function railY(w, x, y0, y1) {
    if (y1 <= y0) return;
    const R = 15, px = (y1 - y0) * 16;
    for (let u = 0; u <= px; u++) for (let h = 0; h <= R; h++) {
        const P = w.WY(x, y1, u, h);
        let c = (u % 4 === 0) ? C.d1 : (u % 4 === 1 ? C.d3 : C.d2);
        if (h === R) c = C.k; else if (h === R - 1) c = C.d6; else if (h === R - 2) c = C.d4; else if (h === R - 3) c = C.k;
        w.b.set(P[0], P[1], c);
    }
}
function mat(w, x, y, alongY) {
    for (let t = 0; t < 32; t++) for (let v = 0; v < 18; v++) {
        const a = alongY ? w.S(x, y - 2) : w.S(x, y);
        /* t along the wall, v out from it */
        const sx = alongY ? a[0] - t + v : a[0] + t - v;
        const sy = a[1] + Math.floor(t / 2) + Math.floor(v / 2);
        let c = (t + v) % 2 ? hex("3a0a12") : hex("4c1018");
        if (v === 0 || v === 17 || t < 1 || t > 30) c = C.k;
        else if (v === 1 || v === 16 || t < 2 || t > 29) c = C.b3;
        else if (v === 3 || v === 14 || t === 3 || t === 28) c = hex("6e1a14");
        w.b.set(sx, sy, c); w.b.set(alongY ? sx + 1 : sx - 1, sy, c);
    }
}
const identity = (x, y) => [x, y];

/* ---- colourways: exact client colours swapped, group by group ---- */
const toHsl = ([r, g, b]) => { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; if (mx === mn) return [0, 0, l]; const d = mx - mn, s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn); let h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h * 60, s, l]; };
const fromHsl = ([h, s, l]) => { h = ((h % 360) + 360) % 360 / 360; const f = (p, q, t) => { if (t < 0) t += 1; if (t > 1) t -= 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < .5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; }; if (!s) return [l * 255, l * 255, l * 255].map(Math.round); const q = l < .5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q; return [f(p, q, h + 1 / 3), f(p, q, h), f(p, q, h - 1 / 3)].map(v => Math.round(v * 255)); };
const colours = n => { const im = piece(n), out = new Set(); for (let i = 0; i < im.rgba.length; i += 4) if (im.rgba[i + 3] > 128) out.add((im.rgba[i] << 16) | (im.rgba[i + 1] << 8) | im.rgba[i + 2]); return out; };
const GROUPS = (() => {
    const parquet = colours("floor_plain_tiles");
    const low = colours("wall_lower_left");
    const carpet = new Set([...colours("floor_mat_straight"), ...colours("floor_mat_middle_crossroad"), ...colours("floor_mat_upper_crossroad")].filter(c => !parquet.has(c)));
    const wall = colours("wall_upper_right_basic");
    const g = new Map();
    const hx = c => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
    for (const c of parquet) if (c) g.set(c, "parquet");
    for (const c of low) if (c) g.set(c, "wood");
    for (const k of ["d0", "d1", "d2", "d3", "d4", "d5", "d6", "d7"]) { const v = C[k]; g.set((v[0] << 16) | (v[1] << 8) | v[2], "wood"); }
    for (const c of wall) { if (!c || g.has(c)) continue; const [h] = toHsl(hx(c)); g.set(c, (h > 55 && h < 240) ? "paperB" : "paperA"); }
    for (const c of carpet) if (c) g.set(c, "carpet");
    return g;
})();
/* each group: [hue, saturation multiplier, lightness multiplier]; no entry leaves it as the client has it */
const WAYS = {
    crimson: { label: "Crimson (the client's)" },
    royal: { label: "Royal blue", carpet: [224, 1.0, 1.15], paperA: [46, .75, 1.0], paperB: [222, .9, .85], wood: [24, .7, .8] },
    emerald: { label: "Emerald", carpet: [150, .95, 1.05], paperA: [52, .5, 1.15], paperB: [152, .75, .85], wood: [28, .6, .75] },
    plum: { label: "Plum", carpet: [292, .85, 1.15], paperA: [330, .55, 1.0], paperB: [268, .55, .85], wood: [340, .45, .7] },
    teal: { label: "Deep teal", carpet: [186, .9, 1.05], paperA: [172, .3, 1.05], paperB: [195, .55, .75], wood: [200, .25, .6], parquet: [36, .45, .9] },
    mustard: { label: "Mustard 70s", carpet: [38, 1.0, 1.35], paperA: [24, .8, .95], paperB: [90, .35, .9], wood: [30, .8, .8] },
    ghost: { label: "Ghost grey", carpet: [350, .14, 1.45], paperA: [40, .08, 1.05], paperB: [200, .08, .95], wood: [30, .12, .85], parquet: [40, .12, .85] },
    bubblegum: { label: "Sugar pink", carpet: [334, .8, 1.7], paperA: [340, .6, 1.2], paperB: [190, .4, 1.15], wood: [10, .35, 1.05], parquet: [30, .5, 1.1] }
};
function recolour(b, name) {
    const W = WAYS[name];
    if (!W || name === "crimson") return;
    const memo = new Map();
    for (let p = 0; p < b.d.length; p += 4) {
        const c = (b.d[p] << 16) | (b.d[p + 1] << 8) | b.d[p + 2];
        let m = memo.get(c);
        if (m === undefined) {
            const g = GROUPS.get(c), spec = g && W[g];
            if (spec) { const [, s, l] = toHsl([b.d[p], b.d[p + 1], b.d[p + 2]]); m = fromHsl([spec[0], Math.min(1, s * spec[1]), Math.min(.96, l * spec[2])]); }
            else m = null;
            memo.set(c, m);
        }
        if (m) { b.d[p] = m[0]; b.d[p + 1] = m[1]; b.d[p + 2] = m[2]; }
    }
}

/* ---- ambient lighting: three channels, stepped and dithered so it stays pixel art ---- */
const LIGHTS = {
    full: null,
    warm: { label: "Warm sconces", amb: [.62, .6, .6], lamp: () => [1.0, .72, .38], r: 165, p: .8, steps: 8 },
    midnight: { label: "After midnight", amb: [.26, .3, .46], lamp: i => i % 4 === 2 ? null : [1.15, .78, .42], r: 175, p: 1.05, steps: 8, own: .55, ownR: 125 },
    neon: { label: "Neon hum", amb: [.26, .2, .38], lamp: i => i % 2 ? [1.25, .28, .85] : [.2, .95, 1.2], r: 165, p: 1.1, steps: 8, own: .3, ownR: 105 },
    moon: { label: "Moonlight", amb: [.24, .3, .48], lamp: i => i % 5 === 0 ? [.95, .7, .4] : null, r: 150, p: .8, steps: 8, shafts: [.55, .7, 1.05], own: .3, ownR: 105 },
    backrooms: { label: "Fluorescent hum", amb: [.74, .72, .46], lamp: i => i % 5 === 3 ? null : [.5, .52, .3], r: 130, p: .55, steps: 8, sallow: .4 },
    emergency: { label: "Emergency power", amb: [.3, .1, .1], lamp: i => i % 3 === 0 ? [1.3, .22, .12] : null, r: 215, p: 1.2, steps: 8, own: .35, ownR: 105 }
};
function light(w, b, name, cam, dim) {
    const M = LIGHTS[name];
    if (!M && !dim) return;
    const lamps = M ? w.lamps.map((l, i) => { const c = l.tele ? [.35, .7, 1] : M.lamp(i); return c ? { ...l, c } : null; }).filter(Boolean) : [];
    const n = M ? M.steps : 8;
    for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
        const p = (y * b.w + x) * 4;
        if (b.d[p] === VOID[0] && b.d[p + 1] === VOID[1] && b.d[p + 2] === VOID[2]) continue;
        let L = M ? [...M.amb] : [1, 1, 1];
        for (const l of lamps) {
            const dx = x - l.x; if (dx > M.r || dx < -M.r) continue;
            const dy = (y - l.y - 34) * 1.6; if (dy > M.r || dy < -M.r) continue;
            const d = Math.sqrt(dx * dx + dy * dy) / M.r;
            if (d < 1) { const f = (1 - d) * (1 - d) * M.p; L[0] += f * l.c[0]; L[1] += f * l.c[1]; L[2] += f * l.c[2]; }
        }
        if (M && M.shafts) {
            /* slanted bars of moonlight, in floor coordinates */
            const fx = ((x - w.ox) + 2 * (y - w.oy)) / 32, fy = (2 * (y - w.oy) - (x - w.ox)) / 32;
            const s = (fx + fy * .6);
            if (((s % 11) + 11) % 11 < 2.2) { L[0] += M.shafts[0]; L[1] += M.shafts[1]; L[2] += M.shafts[2]; }
        }
        if (M && M.own && cam) {
            const dx = x - cam[0], dy = (y - cam[1] + 20) * 1.5;
            const d = Math.sqrt(dx * dx + dy * dy) / M.ownR;
            if (d < 1) { const f = (1 - d) * M.own; L[0] += f; L[1] += f; L[2] += f; }
        }
        if (dim) L = L.map(v => v * dim);
        let r = b.d[p], g = b.d[p + 1], bl = b.d[p + 2];
        if (M && M.sallow) { const lum = r * .3 + g * .59 + bl * .11; r += (lum - r) * M.sallow; g += (lum - g) * M.sallow; bl += (lum - bl) * M.sallow; }
        const t = BAYER[(y & 3) * 4 + (x & 3)] / 16;
        const q = v => Math.floor(v * n + t + 1e-6) / n;
        b.d[p] = Math.min(255, r * q(L[0])); b.d[p + 1] = Math.min(255, g * q(L[1])); b.d[p + 2] = Math.min(255, bl * q(L[2]));
    }
}

/* ---- avatars ---- */
function avatarFile(size, dir, action, frame) { return load(`${AVD}${size}-${dir}-${action}-${frame}.png`); }

/* ---- the building ---- */
function build(cfg) {
    const shape = cfg.shape || "chevron", chevron = shape === "chevron", W = cfg.W || 14, STOREY = 114;
    const LX = chevron ? 80 : 170, LY = chevron ? 80 : 0;
    const top = cfg.top === undefined ? -4 : cfg.top, bot = cfg.bot === undefined ? 5 : cfg.bot;
    const REAL = [2, 1, 0];     // floor index by level: level 2 is the ground, you climb from there
    const stepY = chevron ? 16 * W + STOREY : 8 * W + STOREY, stepX = chevron ? 0 : -16 * W;
    const span = (LX + LY + W + 8) * 16;
    const terraceOx = (bot + 2) * 16 * W;
    const pw = chevron ? (LX + 8) * 32 + 60 : terraceOx + (-top) * 16 * W + LX * 16 + 300;
    const ph = (LX + LY) * 8 + stepY * (bot - top + 1) + 500;
    const ox0 = chevron ? pw >> 1 : terraceOx, oy0 = 200 - top * stepY;
    const master = new Buf(pw, ph, "07060a");
    const w = {
        W, chevron, ox: 0, oy: 0, b: null, lamps: [], sprites: [],
        S(x, y) { return [Math.round((x - y) * 16) + this.ox, Math.round((x + y) * 8) + this.oy]; },
        WX(x, y, u, h) { const p = this.S(x, y); return [p[0] + u, p[1] + Math.floor(u / 2) - h]; },
        WY(x, y, u, h) { const p = this.S(x, y); return [p[0] + u, p[1] - Math.floor(u / 2) - h]; }
    };
    const origin = n => [ox0 + (n * stepX), oy0 + n * stepY];
    const at = (n, x, y) => { const o = origin(n); return [Math.round((x - y) * 16) + o[0], Math.round((x + y) * 8) + o[1]]; };
    /* split the 39 mazes over three real floors */
    const names = H.names2();
    const perFloor = 13;
    const floors = { 2: names.slice(0, 13), 1: names.slice(13, 26), 0: names.slice(26) };
    const DX = chevron ? [3, 10, 27, 34, 41, 48, 55] : [2, 9, 16, 33, 40, 47, 54, 67, 74, 81, 88, 95, 102];
    const DY = chevron ? [5, 12, 29, 36, 43, 50] : [];
    const STAIR = chevron ? 16 : 23;
    const camPx = cfg.avatar ? at(cfg.avatar.n, cfg.avatar.x, cfg.avatar.y) : null;
    const layer = new Buf(pw, ph, "07060a");

    for (let n = top; n <= bot; n++) {
        const o = origin(n);
        w.ox = o[0]; w.oy = o[1]; w.lamps = []; w.sprites = []; w.mats = [];
        layer.d.fill(0);
        for (let i = 0; i < layer.d.length; i += 4) { layer.d[i] = VOID[0]; layer.d[i + 1] = VOID[1]; layer.d[i + 2] = VOID[2]; layer.d[i + 3] = 255; }
        w.b = layer;
        const real = floors[n];
        const seqX = real ? real.slice(0, 7) : [], seqY = real ? real.slice(7) : [];

        /* walls */
        H.wallRunX(w, 0, LX, 0);
        H.wallRunY(w, 0, 0, chevron ? LY : W);

        /* floor */
        for (let Y = 0; Y < (chevron ? LY : W); Y++) for (let X = 0; X < LX; X++) {
            if (chevron && X >= W && Y >= W) continue;
            const smp = floorSample(w, X, Y);
            tile(w, X, Y, smp);
        }
        /* slab edges */
        const pal = ["000000", "c79556", "b1804a", "9d7146", "9d7146", "895e39", "000000", "895e39", "4d2312", "895e39", "4d2312", "000000"].map(hex);
        const slab = (fn, len) => { for (let u = 0; u <= len; u++) pal.forEach((c, d) => { const P = fn(u, -1 - d); layer.set(P[0], P[1], d >= 1 && d <= 5 && ((u >> 1) & 3) === 0 ? c.map(v => v * .86 | 0) : c); }); };
        if (chevron) {
            slab((u, h) => w.WX(W, W, u, h), (LX - W) * 16);
            slab((u, h) => w.WY(W, LY, u, h), (LY - W) * 16);
        } else slab((u, h) => w.WX(0, W, u, h), LX * 16);
        slab((u, h) => w.WY(LX, W, u, h), W * 16);

        /* doors, lamps, signs on the two visible walls only */
        const pending = [];
        DX.forEach((x, i) => {
            const name = seqX[i];
            H.door(w, x, 0, { open: cfg.open && cfg.open[0] === n && cfg.open[1] === "x" && cfg.open[2] === i, hover: cfg.hover && cfg.hover[0] === n && cfg.hover[1] === "x" && cfg.hover[2] === i });
            mat(w, x, 0, false);
            H.lamp(w, x + 5.5, 0, {});
            if (name) pending.push({ x: x + 1, y: 0, h: 34, name, max: 17, hover: cfg.hover && cfg.hover[0] === n && cfg.hover[1] === "x" && cfg.hover[2] === i });
        });
        if (chevron) DY.forEach((y, i) => {
            const name = seqY[i];
            H.door(w, 0, y, { mapY: true });
            mat(w, 0, y, true);
            H.lamp(w, 0, y + 3.5, { mapY: true });
            if (name) pending.push({ x: 0, y: y - 1, h: 34, name, max: 17, alongY: true });
        });
        /* the flights up to the floor above */
        if (n > top) { stairsX(w, STAIR); if (chevron) stairsY(w, STAIR); }
        const upper = floors[n - 1];
        if (upper) {
            const lab = `Up to Floor ${3 - (n - 1)} (${upper[0][0].toUpperCase()} to ${upper[upper.length - 1][0].toUpperCase()})`;
            pending.push({ x: STAIR + 6, y: 2.5, h: 6, name: lab, max: 13, alongY: true });
            if (chevron) pending.push({ x: 2.5, y: STAIR + 6, h: 6, name: lab, max: 13 });
        }

        /* scenery, including the real teleports either side of each flight */
        const kind = "doorD";
        if (!cfg.noTele) { teleport(w, kind, STAIR + 8, 0); if (chevron) teleport(w, kind, 0, STAIR + 8, { flip: true }); }
        DX.forEach((x, i) => { if (i % 2 === 1 && x + 4 > STAIR + 6) H.furni(w, "hw_plant_a_0_0_0", x + 4, 0); });
        if (chevron) {
            H.furni(w, "hw_statue_a_0_0_0", 0, 0, {});
            const sofa = (x) => { H.furni(w, ["hw_sofa3_a_0_2_0", "hw_sofa3_b_0_2_0"], x, 0, { flip: true }); H.furni(w, "hw_sofa2_a_0_2_0", x + 1, 0, { flip: true }); H.furni(w, "hw_sofa1_a_0_2_0", x + 2, 0, { flip: true }); };
            sofa(61);
        }
        if (cfg.avatar && cfg.avatar.n === n && cfg.avatarS) {
            const a = cfg.avatar;
            w.sprites.push({ depth: a.x + a.y + .5, draw: () => {
                const im = avatarFile("s", a.dir, a.action || "std", a.frame || 0), P = w.S(a.x, a.y);
                layer.blit(im, P[0] - 16, P[1] + 8 - (im.h - 6));
            }});
        }
        w.sprites.sort((p, q) => p.depth - q.depth).forEach(s => s.draw());

        /* the low wall on the near edges, broken where a flight comes up from below */
        const gapX = n < bot ? [STAIR + (chevron ? W : 0), STAIR + (chevron ? W : 0) + 6] : null;
        if (chevron) {
            railX(w, W, gapX ? gapX[0] : LX, W); if (gapX) railX(w, gapX[1], LX, W);
            railY(w, W, W, gapX ? gapX[0] : LY); if (gapX) railY(w, W, gapX[1], LY);
        } else {
            railX(w, 0, gapX ? gapX[0] : LX, W); if (gapX) railX(w, gapX[1], LX, W);
        }

        /* colour, light, then the signs which stay readable under any light */
        const way = (cfg.waysByFloor && cfg.waysByFloor[((n % cfg.waysByFloor.length) + cfg.waysByFloor.length) % cfg.waysByFloor.length]) || cfg.way || "crimson";
        recolour(layer, way);
        const dim = cfg.floorDim ? (n === (cfg.avatar ? cfg.avatar.n : 1) ? 0 : cfg.floorDim) : 0;
        light(w, layer, cfg.light || "full", n === (cfg.avatar && cfg.avatar.n) ? camPx : null, dim || (LIGHTS[cfg.light] && real === undefined ? .7 : 0));
        for (const s of pending) H.signX(layer, w, s, 2, identity);

        /* over the floor above */
        for (let p = 0; p < layer.d.length; p += 4) {
            if (layer.d[p] === VOID[0] && layer.d[p + 1] === VOID[1] && layer.d[p + 2] === VOID[2]) continue;
            master.d[p] = layer.d[p]; master.d[p + 1] = layer.d[p + 1]; master.d[p + 2] = layer.d[p + 2];
        }
    }
    return { b: master, at, cfg };
}

function shot(world, px, py, vw, vh, zoom, o) {
    /* zoom 1: 1:1. zoom 2: doubled. full: Scale2x. Zoomed views get the real m-size Habbo. */
    o = o || {};
    const qw = Math.ceil(vw / zoom), qh = Math.ceil(vh / zoom);
    const cx = px - (qw >> 1), cy = py - (qh >> 1);
    const raw = world.b.crop(cx, cy, qw, qh);
    let out;
    if (zoom === 1) out = raw;
    else if (o.full) out = raw.scale2x();
    else { out = new Buf(qw * zoom, qh * zoom); out.paste(raw, 0, 0, zoom); }
    const a = world.cfg.avatar;
    if (a && zoom === 2 && !world.cfg.avatarS) {
        const im = avatarFile("m", a.dir, a.action || "std", a.frame || 0), P = world.at(a.n, a.x, a.y);
        const fx = (P[0] - cx) * 2, fy = (P[1] + 8 - cy) * 2;
        for (let j = -5; j <= 5; j++) for (let i = -18; i <= 18; i++) if (i * i / 324 + j * j / 25 < 1 && (i + j) % 2 === 0) { const X = fx + i, Y = fy + j; if (X >= 0 && Y >= 0 && X < out.w && Y < out.h) out.set(X, Y, out.get(X, Y).map(v => v * .55)); }
        const M = LIGHTS[world.cfg.light];
        const f = M ? (M.own ? M.amb.map(v => Math.min(1.05, v + M.own + .28)) : M.amb.map(v => Math.min(1.05, v + .3))) : [1, 1, 1];
        const x0 = fx - (im.w >> 1), y0 = fy - im.h + 11;
        for (let j = 0; j < im.h; j++) for (let i = 0; i < im.w; i++) { const q = (j * im.w + i) * 4; if (im.rgba[q + 3] < 128) continue; out.set(x0 + i, y0 + j, [Math.min(255, im.rgba[q] * f[0]), Math.min(255, im.rgba[q + 1] * f[1]), Math.min(255, im.rgba[q + 2] * f[2])]); }
    }
    return out;
}

module.exports = { build, shot, teleport, WAYS, LIGHTS, Buf, H, TELE, TREG, avatarFile, mat, railX, railY };

} };
MODULES["hw3.js"] = { dir: "/site/tools/hallway-editor/render", run: function (module, exports, require, __dirname) {
/* Third pass: a real floor plan. Every floor is a set of rectangles at a height; walls,
   slab edges and low walls are worked out from which tiles exist. */
const fs = require("fs");
const Parts = require("../furni-parts.js");
const H = require("./hw.js");
const FloorLamps = require("./floor-lamps.js");
const EdgeItems = require("./edge-items.js");
const RopeBarrier = require("./rope-barrier.js");
const Archway = require("./archway.js");
const Garland = require("./garland.js");
const WALL_ITEM = new Map(require("../wall-items.js").map(i => [i.id, i]));
const HallWindow = require("./hall-window.js");
const FLOOR_PIECES = (() => { try { return require("../wall-items.js").floor || {}; } catch (e) { return {}; } })();
const glowsAfterDark = c => (c[0] === 46 && c[1] === 224 && c[2] === 124) || (c[0] === 255 && c[1] === 255 && c[2] === 255);
/* a gallery light's lit art: the pixels it changes from the unlit art (its glass and flame) are the ones that glow. glowsAfterDark's two colours
   aren't in them, so the egg lights went grey at night with their lamps on (29 Nov 2026 scan, gallery 3) */
const litGlowMemo = new Map(), litGlow = (f, lf) => { const key = f + "|" + lf; if (!litGlowMemo.has(key)) { const a = wallArt(f), b = wallArt(lf), m = new Uint8Array(b.w * b.h); if (a.w === b.w && a.h === b.h) for (let i = 0; i < m.length; i++) { const q = i * 4; m[i] = a.rgba[q] !== b.rgba[q] || a.rgba[q + 1] !== b.rgba[q + 1] || a.rgba[q + 2] !== b.rgba[q + 2] ? 1 : 0; } litGlowMemo.set(key, m); } return litGlowMemo.get(key); };
const wallArtCache = new Map(), wallArt = f => { if (!wallArtCache.has(f)) wallArtCache.set(f, H_readPng(require("path").join(__dirname, "../art/wall", f))); return wallArtCache.get(f); };
const H_readPng = require("path").resolve(__dirname, "../../png-decode.js") && require("../../png-decode.js").readPng;
const W2 = require("./hw2.js");
const { Buf, hex, piece, load, C, modPx, acrossMap, BAYER } = H;
const { teleport, avatarFile } = W2;
const VOID = [7, 6, 10];
const straight = piece("floor_mat_straight"), crossPc = piece("floor_mat_middle_crossroad"), plain = piece("floor_plain_tiles");
const m4 = v => ((v % 4) + 4) % 4;

/* ---- rugs ---- */
const RUG = (() => {
    const parquet = new Set(); for (let i = 0; i < plain.rgba.length; i += 4) if (plain.rgba[i + 3] > 128) parquet.add((plain.rgba[i] << 16) | (plain.rgba[i + 1] << 8) | plain.rgba[i + 2]);
    const at = (a, b) => modPx(straight, true, 0, 0, a - b, Math.floor((a + b) / 2));
    const num = c => c ? (c[0] << 16) | (c[1] << 8) | c[2] : -1;
    const core = new Set([0x510000, 0x730000]);
    const line = []; for (let b = 0; b < 128; b++) line.push(at(68, b));
    let s0 = 0; while (s0 < 128 && (!line[s0] || parquet.has(num(line[s0])) )) s0++;
    let e0 = s0; for (let b = s0; b < 64; b++) if (line[b] && !core.has(num(line[b]))) e0 = b + 1;
    e0 += 2;
    return { ramp: [hex("000000"), ...line.slice(s0, e0).filter(Boolean)], core: e0, at };
})();
const CHAMFER = 30;
/* how deep the border is: the ramp after it is the rug's own stripes, which a cut corner leaves to the rug */
const RUG_BORDER = (() => { const core = new Set(); for (let i = 0; i < 32; i++) for (let j = 0; j < 16; j++) { const c = RUG.at(68 + i, RUG.core + j); if (c) core.add((c[0] << 16) | (c[1] << 8) | c[2]); } const i = RUG.ramp.findIndex((c, k) => k > 0 && c && core.has((c[0] << 16) | (c[1] << 8) | c[2])); return i < 0 ? RUG.ramp.length : i; })();
function rugAt(R, X, Y, dx, dy) {
    const a = Math.floor(X * 16 + (dx + 2 * dy) / 2), b = Math.floor(Y * 16 + (2 * dy - dx) / 2);
    const a0 = R.x0 * 16, a1 = R.x1 * 16, b0 = R.y0 * 16, b1 = R.y1 * 16;
    if (a < a0 || a >= a1 || b < b0 || b >= b1) return null;
    const da = a - a0, db = a1 - 1 - a, dc = b - b0, dd = b1 - 1 - b;
    const r = Math.min(da, db, dc, dd);
    if (r < RUG.ramp.length) return RUG.ramp[r];
    return R.alongY ? RUG.at(68 + (((b % 32) + 32) % 32), RUG.core + (((a % 16) + 16) % 16)) : RUG.at(68 + (((a % 32) + 32) % 32), RUG.core + (((b % 16) + 16) % 16));
}

/* ---- rug corners (8 Nov 2026, the owner's, from the client's own rugs) ----
   A square corner has the client's rosette in it, the border's stripes curling round it: lifted from floor_mat_upper_end, whose mat has one
   in its top corner, and used for all four corners counting in from each. Only its ornament and border are used; the rug's own stripes
   carry on underneath. A rug with chamfer: true has its corners cut a tile across instead, the border following the cut, as the client's
   floor_mat_*_corner pieces have, and no rosette. */
const CORNER = (() => {
    const im = piece("floor_mat_upper_end"), N = 28, wood = new Set(); for (let i = 0; i < plain.rgba.length; i += 4) if (plain.rgba[i + 3] > 128) wood.add((plain.rgba[i] << 16) | (plain.rgba[i + 1] << 8) | plain.rgba[i + 2]);
    const at = (a, b) => { const px = 128 + a - b, py = Math.ceil((a + b) / 2); if (px < 0 || py < 0 || px >= im.w || py >= im.h) return null; const q = (py * im.w + px) * 4; return im.rgba[q + 3] < 128 ? null : [im.rgba[q], im.rgba[q + 1], im.rgba[q + 2]]; };
    const isRug = c => c && !wood.has((c[0] << 16) | (c[1] << 8) | c[2]) && !(c[0] < 30 && c[1] < 30 && c[2] < 30);
    let a0 = 1e9, b0 = 1e9; for (let a = 0; a < 128; a++) for (let b = 0; b < 128; b++) if (isRug(at(a, b))) { if (a < a0) a0 = a; if (b < b0) b0 = b; }
    /* the rug's own stripes and fill, which the patch leaves to the rug */
    const plainCols = new Set(); for (let i = 0; i < 32; i++) for (let j = 0; j < 16; j++) { const c = RUG.at(68 + i, RUG.core + j); if (c) plainCols.add((c[0] << 16) | (c[1] << 8) | c[2]); }
    /* inside the border, the client's mat is one flat colour where ours has its woven stripes: that fill is left to the rug too, or each
       corner laid a flat square over the stripes, and on a rug 4 tiles across the two at an end met and blanked its middle (14 Nov 2026, his) */
    const num = c => (c[0] << 16) | (c[1] << 8) | c[2], coreAt = RUG.ramp.findIndex(c => c && plainCols.has(num(c))), fillC = at(a0 + N - 1, b0 + N - 1);
    const px = []; for (let v = 0; v < N; v++) for (let u = 0; u < N; u++) { const c = at(a0 + u, b0 + v); px.push(c && isRug(c) && !plainCols.has(num(c)) && !(coreAt > 0 && fillC && Math.min(u, v) + 1 >= coreAt && num(c) === num(fillC)) ? c : null); }
    return { N, get: (u, v) => u >= 0 && v >= 0 && u < N && v < N ? px[v * N + u] : null };
})();
/* The rosette copied in screen pixels (14 Nov 2026, his: "the more detailed newer rug corners don't align correctly"). CORNER above reads the
   client's piece through rug coordinates, and every pixel went screen -> rug -> screen with a different rounding each way, so every other
   pixel was its neighbour's (a speckle where the border's stripes broke off), and one corner mirrored to all four can't be pixel-true on
   the two upright ones. Here each kind of corner is the client's own art, moved as a whole, never turned (a 2:1 staircase turned half round
   lands its pixel pairs one out: the bottom-left edge came out speckled, 14 Nov 2026, his): the top and right corners and the top two edges
   from floor_mat_upper_end, the bottom and left corners and the bottom two edges from floor_mat_lower_end, which draws exactly those. Where
   each sits is found once, by laying it over our own plain corner and taking the place where the most of its border stripes land on ours. */
let SCORNER;
const SEARCH_CORNERS = false;
function screenCorners() {
    if (SCORNER) return SCORNER;
    const wood = new Set(); for (let i = 0; i < plain.rgba.length; i += 4) if (plain.rgba[i + 3] > 128) wood.add((plain.rgba[i] << 16) | (plain.rgba[i + 1] << 8) | plain.rgba[i + 2]);
    const num = c => (c[0] << 16) | (c[1] << 8) | c[2], isRug = c => c && !wood.has(num(c)) && !(c[0] < 30 && c[1] < 30 && c[2] < 30);
    const plainCols = new Set(); for (let i = 0; i < 32; i++) for (let j = 0; j < 16; j++) { const c = RUG.at(68 + i, RUG.core + j); if (c) plainCols.add(num(c)); }
    const fill = new Set();
    /* each piece: its pixels, and its rug's extent in its own rug coordinates (px = 128 + a - b, py = (a + b) / 2) */
    const pieceOf = name => { const im = piece(name), pp = (x, y) => { if (x < 0 || y < 0 || x >= im.w || y >= im.h) return null; const q = (y * im.w + x) * 4; return im.rgba[q + 3] < 128 ? null : [im.rgba[q], im.rgba[q + 1], im.rgba[q + 2]]; };
        let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
        for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) if (isRug(pp(x, y))) { const s = x - 128, t = 2 * y, a = Math.round((t + s) / 2), b = Math.round((t - s) / 2); a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
        /* its fill: every colour in the middle of its rug, which ours has its own weave for */
        for (let y = 56; y < 76; y++) for (let x = 108; x < 148; x++) { const c = pp(x, y); if (isRug(c)) fill.add(num(c)); }
        return { pp, a0, a1, b0, b1 }; };
    const upper = pieceOf("floor_mat_upper_end"), lower = pieceOf("floor_mat_lower_end"), FROM = { "1,1": upper, "-1,1": upper, "-1,-1": lower, "1,-1": lower };
    /* our own plain corners, on a rug eight tiles square */
    const F = rugField([{ x0: 0, x1: 8, y0: 0, y1: 8 }]); for (const c of F.corners) c.small = true; F.plainEdges = true;
    const ours = (SX, SY) => rugFieldAt(F, 0, 0, SX, SY), ramp = new Set(RUG.ramp.filter(Boolean).map(num));
    const kinds = {};
    /* a piece pixel worth taking: its medallion and its border's turn, not its flat fill or the rug's own stripes */
    const take = c => c && isRug(c) && !plainCols.has(num(c)) && !fill.has(num(c)), edge = c => !!c && !wood.has(num(c));
    /* the top and bottom corners first, against our plain border: their edges then become the straight edges everywhere (edgeAt), and the
       two side corners are fitted against those, so the four agree to the pixel */
    const F2 = rugField([{ x0: 0, x1: 8, y0: 0, y1: 8 }]); for (const c of F2.corners) c.small = true;
    for (const pass of [0, 1]) for (const c of F.corners) {
        if ((c.sa === c.sb) !== (pass === 0)) continue;
        if (pass === 1) SCORNER = { kinds, take, edge };
        const ref = pass === 0 ? ours : (SX, SY) => rugFieldAt(F2, 0, 0, SX, SY);
        const A = c.A, B = c.B, key = c.sa + "," + c.sb, P = FROM[key];
        /* where the piece's matching corner lands on ours, then the best fit a few pixels either way. The places were found once by a search
           across the whole piece (14 Nov 2026): worked out from the lower piece's own extent, its corners came out a tile inward */
        const est = { "1,1": [128, 16], "-1,1": [94, 2], "-1,-1": [127, -15], "1,-1": [161, -1] }[key];
        const CX = A - B, CY = (A + B) / 2;
        /* pinned where the search put them on 14 Nov (his signed-off look): the 15 Nov fix to the straight edges' tie-break moved the
           right-hand medallion's best fit 3 px, so the search no longer runs (SEARCH_CORNERS = true to run it again) */
        let best = SEARCH_CORNERS ? null : { hit: -1, ox: est[0], oy: est[1] };
        if (SEARCH_CORNERS) for (let oy = est[1] - 3; oy <= est[1] + 3; oy++) for (let ox = est[0] - 3; ox <= est[0] + 3; ox++) {
            let hit = 0;
            for (let dy = -40; dy <= 40; dy++) for (let dx = -80; dx <= 80; dx++) {
                const SX = Math.round(CX) + dx, SY = Math.round(CY) + dy, o = ref(SX, SY); if (!o || !ramp.has(num(o))) continue;
                const p = P.pp(SX + ox, SY + oy); if (p && num(p) === num(o)) hit++;
            }
            if (!best || hit > best.hit) best = { hit, ox, oy };
        }
        kinds[key] = { k: 1, pp: P.pp, ox: best.ox, oy: best.oy, A, B, fit: best.hit };
    }
    return (SCORNER = { kinds, take, edge });
}
/* how far in from a corner (in rug units, each way) the piece's own pixels are used, and how far either side of the corner's middle line */
const ROSETTE_ZONE = 30, ROSETTE_HALF = 12;      // just the medallion (14 Nov 2026, his: "your corner pieces need to be cropped smaller"): the two pieces draw some edges a stripe apart, so the stripes round it are ours
/* the rosette's pixel at screen (SX, SY) for corner c, or null */
function rosetteAt(c, SX, SY) {
    const S = screenCorners(), K = S.kinds[c.sa + "," + c.sb]; if (!K) return null;
    /* the fit was found for the test rug's corner at (K.A, K.B); every other corner of the kind is that one moved along the floor */
    const mx = (c.A - c.B) - (K.A - K.B), my = ((c.A + c.B) - (K.A + K.B)) / 2;
    const p = K.pp(K.k * (SX - mx) + K.ox, K.k * (SY - my) + K.oy);
    return S.take(p) ? p : null;
}
/* the convex corners of a joined shape: where it is, which way is in, and whether it's cut */
/* small: the rug is 2 or 3 tiles across there, too narrow for the rosette (14 Nov 2026, his: "for rug sections that are 2 or 3 tiles wide,
   we need to use the simpler pattern we used to have"), so that corner is the plain border turning, as before the rosettes came in */
function rugCorners(set, cut) {
    const out = [], has = (x, y) => set.has(x + "," + y);
    const run = (X, Y, dx, dy) => { let n = 0; while (n < 4 && has(X + dx * n, Y + dy * n)) n++; return n; };
    /* ...and wide enough both ways, not only long enough along its two edges (16 Nov 2026, his: "rug corner bug", Floor 1 32,26): the
       outside corner of an L where a 2-wide run meets a 3-wide one runs on for tiles along both edges, so it was given the medallion with no
       room across for it. A medallion needs the 4 x 4 tiles in from its corner to be all rug. */
    const roomy = (X, Y, sa, sb) => { for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if (!has(X + sa * i, Y + sb * j)) return false; return true; };
    const push = (o, X, Y) => { o.small = Math.min(run(X, Y, o.sa, 0), run(X, Y, 0, o.sb)) <= 3 || !roomy(X, Y, o.sa, o.sb); out.push(o); };
    for (const k of set) { const [X, Y] = k.split(",").map(Number), c = cut.has(k), out = { push: o => push(o, X, Y) };
        if (!has(X - 1, Y) && !has(X, Y - 1)) out.push({ A: X * 16, B: Y * 16, sa: 1, sb: 1, flat: true, cut: c });
        if (!has(X + 1, Y) && !has(X, Y - 1)) out.push({ A: X * 16 + 15, B: Y * 16, sa: -1, sb: 1, flat: false, cut: c });
        if (!has(X + 1, Y) && !has(X, Y + 1)) out.push({ A: X * 16 + 15, B: Y * 16 + 15, sa: -1, sb: -1, flat: true, cut: c });
        if (!has(X - 1, Y) && !has(X, Y + 1)) out.push({ A: X * 16, B: Y * 16 + 15, sa: 1, sb: -1, flat: false, cut: c }); }
    return out;
}
/* Touching rugs join: the border is worked out from the shape they make together, so it runs round
   the outside of the whole thing, in and out of its corners, and never across a join. */
function rugField(rugs) {
    const set = new Set();
    for (const r of rugs) for (let X = r.x0; X < r.x1; X++) for (let Y = r.y0; Y < r.y1; Y++) set.add(X + "," + Y);
    /* each joined shape's stripes run along its longer side */
    const along = new Map();
    for (const start of set) {
        if (along.has(start)) continue;
        const q = [start], seen = [start]; along.set(start, false);
        let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
        while (q.length) {
            const k = q.pop(), [X, Y] = k.split(",").map(Number);
            if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y;
            for (const n of [(X + 1) + "," + Y, (X - 1) + "," + Y, X + "," + (Y + 1), X + "," + (Y - 1)]) if (set.has(n) && !along.has(n)) { along.set(n, false); q.push(n); seen.push(n); }
        }
        const v = (y1 - y0) > (x1 - x0);
        for (const k of seen) along.set(k, v);
    }
    const cut = new Set(); for (const r of rugs) if (r.chamfer) for (let X = r.x0; X < r.x1; X++) for (let Y = r.y0; Y < r.y1; Y++) cut.add(X + "," + Y);
    /* plain corners (14 Nov 2026, his): a rug with plainCorners gives every corner of the joined shape it's part of the plain turn, no medallion */
    const plain = new Set();
    for (const r of rugs) if (r.plainCorners) { const q = [r.x0 + "," + r.y0]; if (plain.has(q[0])) continue; plain.add(q[0]);
        while (q.length) { const [X, Y] = q.pop().split(",").map(Number); for (const n of [(X + 1) + "," + Y, (X - 1) + "," + Y, X + "," + (Y + 1), X + "," + (Y - 1)]) if (set.has(n) && !plain.has(n)) { plain.add(n); q.push(n); } } }
    const corners = rugCorners(set, cut); for (const c of corners) if (plain.has(Math.floor(c.A / 16) + "," + Math.floor(c.B / 16))) c.small = true;
    /* a joined shape with a cut corner keeps the border by distance (the ramp) all the way round: the cut's border is the ramp, and the
       client-copied straight edges switched to it partway along each edge, a kink in the stripes (15 Nov 2026 scan) */
    const cutShape = new Set();
    for (const k0 of cut) { if (cutShape.has(k0)) continue; const q = [k0]; cutShape.add(k0);
        while (q.length) { const [X, Y] = q.pop().split(",").map(Number); for (const n of [(X + 1) + "," + Y, (X - 1) + "," + Y, X + "," + (Y + 1), X + "," + (Y - 1)]) if (set.has(n) && !cutShape.has(n)) { cutShape.add(n); q.push(n); } } }
    return { set, along, near: new Map(), corners, cornerNear: new Map(), cutShape };
}
/* ---- the small-squares floor (8 Nov 2026): the floor inside the entrance's tunnel, laid where you drag it, as a rug is. The hallway's own
   wood, cut into squares half a tile across, each with a dark groove along its far edges and a light one along its near edges, as the
   client's tunnel floor has. Stored with the rugs as { x0, x1, y0, y1, style: "small" }; the renderer keeps them apart from the rugs. */
const shade = (c, k) => c && [Math.min(255, Math.round(c[0] * k)), Math.min(255, Math.round(c[1] * k)), Math.min(255, Math.round(c[2] * k))];
/* The tiles themselves are the client's: the tunnel floor in entry_lower_right, small bevelled squares half a tile across, each with
   its own grain, lit on the near-left and dark on the far edges. One 16 x 8 pixel repeat of it, lined up so its grooves fall where
   the floor's half-tile lines do (8 Nov: "it looks more like a grid overlayed on top of the normal floor, rather than the small tiles
   seen in the real hallways"). */
const SMALL_TILE = (() => { const im = piece("entry_lower_right"), out = []; for (let j = 0; j < 8; j++) for (let i = 0; i < 16; i++) { const q = ((36 + j) * im.w + 60 + i) * 4; out.push([im.rgba[q], im.rgba[q + 1], im.rgba[q + 2]]); } return out; })();
/* Where small squares cover part of one of the floor's big tiles (2 x 2 half-tile cells), what's left of the big tile takes their shape
   (10 Nov 2026, his): along a new edge it gets the big tile's own edge, copied from the tile's matching edge at the same place along it:
   the groove and highlight on a far edge, the lowlight on a near one. Inside, the tile is untouched. One, two or three cells covered alike. */
const SMALL_FAR = 3, SMALL_NEAR = 14;
function morphed(lv, X, Y, base) {
    const sm = lv.smalls; if (!sm || !sm.length) return base;
    const set = lv.smallSet || (lv.smallSet = (() => { const s = new Set(); for (const r of sm) for (let x = r.x0; x < r.x1; x++) for (let y = r.y0; y < r.y1; y++) s.add(x + "," + y); return s; })());
    const cov = (x, y) => set.has(x + "," + y); if (cov(X, Y)) return base;
    const ox = m4(X) % 2, oy = m4(Y) % 2;      // 0: the big tile's far half on that axis, 1: its near half
    const fa = ox === 1 && cov(X - 1, Y), na = ox === 0 && cov(X + 1, Y), fb = oy === 1 && cov(X, Y - 1), nb = oy === 0 && cov(X, Y + 1);
    if (!fa && !na && !fb && !nb) return base;
    return (dx, dy) => {
        const a = (dx + 2 * dy) / 2, b = (2 * dy - dx) / 2;
        const sa = fa && a < SMALL_FAR ? -1 : na && a >= SMALL_NEAR ? 1 : 0, sb = fb && b < SMALL_FAR ? -1 : nb && b >= SMALL_NEAR ? 1 : 0;
        if (!sa && !sb) return base(dx, dy);
        return modPx(plain, false, 2 + m4(X + sa), 2 + m4(Y + sb), dx, dy) || base(dx, dy);
    };
}
function smallAt(list, X, Y, dx, dy, base) {
    const a = Math.floor(X * 16 + (dx + 2 * dy) / 2), b = Math.floor(Y * 16 + (2 * dy - dx) / 2), TX = Math.floor(a / 16), TY = Math.floor(b / 16);
    if (!list.some(r => TX >= r.x0 && TX < r.x1 && TY >= r.y0 && TY < r.y1)) return null;
    if (!base(dx, dy)) return null;
    const sx = (X - Y) * 16 + dx, sy = (X + Y) * 8 + dy;
    return SMALL_TILE[(((sy % 8) + 8) % 8) * 16 + (((sx % 16) + 16) % 16)];
}
/* ---- arrow tiles (8 Nov 2026): one of the floor's big squares with a triangle cut into it, as the real hallways have. { x, y, dir }:
   x, y the square's near tile (even, as the floor's squares are), dir 0 to 3 the way it points: +x, +y, -x, -y. The editor links two, and
   stepping on one takes you to the other (live-arrows.js); here it's only drawn. */
const ARROW_TRI = [[26, 16], [8, 5], [8, 27]];
function arrowAt(list, X, Y, dx, dy, base) {
    const a = X * 16 + (dx + 2 * dy) / 2, b = Y * 16 + (2 * dy - dx) / 2;
    for (const ar of list) {
        let u = a - ar.x * 16, v = b - ar.y * 16; if (u < 0 || v < 0 || u >= 32 || v >= 32) continue;
        /* into the square's own frame, pointing along +x */
        const d = ((ar.dir || 0) % 4 + 4) % 4; if (d === 1) [u, v] = [v, 32 - u]; else if (d === 2) [u, v] = [32 - u, 32 - v]; else if (d === 3) [u, v] = [32 - v, u];
        /* how far inside the triangle, and which edge is nearest */
        let dist = 1e9, edge = 0;
        for (let i = 0; i < 3; i++) { const [x0, y0] = ARROW_TRI[i], [x1, y1] = ARROW_TRI[(i + 1) % 3], ex = x1 - x0, ey = y1 - y0, len = Math.hypot(ex, ey), dd = ((u - x0) * ey - (v - y0) * ex) / len; if (dd < dist) { dist = dd; edge = i; } }
        if (dist < -0.2) return null;
        const c = base(dx, dy); if (!c) return null;
        /* a groove all round, lit along the edges that face the light (up and to the left on screen) and dark along the others */
        if (dist < 1.3) return shade(c, .42);
        if (dist < 2.5) { const lit = d === 0 ? edge !== 0 : d === 2 ? edge === 0 : d === 1 ? edge === 2 : edge === 1; return shade(c, lit ? 1.22 : .7); }
        return c;
    }
    return null;
}
/* A narrow rug keeps its weave (16 Nov 2026, his: "narrow needs weave", as the client's own hall runner has it). Where the rug is too narrow
   for the whole border (RUG_BORDER deep each side) and a field at least FIELD_MIN across, the border gives way instead: it's cut short
   from the inside, the plain band inside the accent line going first, so a 3-wide rug is its stripes and accent line, then 12 units of
   weave; a 2-wide one loses some inner stripes too. Before this the field went (15 Nov scan, for the lone dotted line it made down a 3-wide
   rug), first a whole tile at a time, which left tile-shaped blocks of weave wherever narrow runs met.
   How deep the border is at a pixel comes from how far in the rug goes there: the most any point within FIELD_WIN of it is from an edge.
   Worked out once per tile on 16 x 16 rug units, and only for tiles with an edge near enough to matter. */
const FIELD_MIN = 12, FIELD_WIN = 8;
function rugDepth(F, TX, TY, key, near) {
    const m = F.depth || (F.depth = new Map()); let v = m.get(key);
    if (v !== undefined) return v;
    const A0 = TX * 16, B0 = TY * 16, M = FIELD_WIN, N = 16 + 2 * M, CAP = RUG_BORDER + FIELD_MIN;
    /* r at each point round the tile, as rugFieldAt measures it, capped where the full border fits anyway */
    const r = new Uint8Array(N * N); let low = false;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const a = A0 - M + i, b = B0 - M + j; let d0 = CAP;
        for (let n = 0; n < near.length; n += 2) {
            const ax = near[n], by = near[n + 1], da = a < ax ? ax - a - 1 : a >= ax + 16 ? a - ax - 16 : 0, db = b < by ? by - b - 1 : b >= by + 16 ? b - by - 16 : 0;
            const d = Math.max(da, db); if (d < d0) d0 = d;
        }
        r[j * N + i] = d0;
    }
    const h = new Uint8Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let o = 0; for (let t = Math.max(0, i - M); t <= Math.min(N - 1, i + M); t++) if (r[j * N + t] > o) o = r[j * N + t]; h[j * N + i] = o; }
    v = new Uint8Array(256);
    for (let u = 0; u < 16; u++) for (let w = 0; w < 16; w++) {
        let o = 0; for (let t = w; t <= w + 2 * M; t++) if (h[t * N + u + M] > o) o = h[t * N + u + M];
        /* the deepest point nearby is the middle of the rug here: leave FIELD_MIN / 2 of weave either side of it */
        const depth = Math.max(1, Math.min(RUG_BORDER, o - FIELD_MIN / 2 + 1)); v[w * 16 + u] = depth; if (depth < RUG_BORDER) low = true;
    }
    if (!low) v = null;      // the whole border fits all over this tile
    m.set(key, v);
    return v;
}
/* Hallway II (28 Nov 2026): the Hallway's own rug, border, medallions and all, in the client's palette-2 carpet colours */
function rugFieldAt(F, X, Y, dx, dy, mirrored) {
    const c = rugField0(F, X, Y, dx, dy, mirrored);
    return GHP && GHP.h2 && c ? h2c(H2_RUG, c) : c;
}
function rugField0(F, X, Y, dx, dy, mirrored) {
    const a = Math.floor(X * 16 + (dx + 2 * dy) / 2), b = Math.floor(Y * 16 + (2 * dy - dx) / 2);
    const TX = Math.floor(a / 16), TY = Math.floor(b / 16), key = TX + "," + TY;
    if (!F.set.has(key)) return null;
    let near = F.near.get(key);
    if (!near) {
        near = []; const R = Math.ceil(RUG.ramp.length / 16);
        for (let i = TX - R; i <= TX + R; i++) for (let j = TY - R; j <= TY + R; j++) if (!F.set.has(i + "," + j)) near.push(i * 16, j * 16);
        F.near.set(key, near);
    }
    /* the nearest edge too, which side of the rug it is and where (side: 0 = low a, 1 = high a, 2 = low b, 3 = high b; at: its first rug unit) */
    /* A tile straight across (outside on one axis only) wins a tie with one diagonally across: on the row where the two are the same
       distance, the diagonal one, met first, gave the pixel to the other edge, and the border kinked once per tile along the bottom-left
       and top-right edges (15 Nov 2026 scan). A straight tile's side is the axis it's outside on. */
    let r = 1e9, side = -1, at = 0, straightWon = false, wax = 0, wby = 0;
    for (let n = 0; n < near.length; n += 2) {
        const ax = near[n], by = near[n + 1];
        const outA = a < ax || a >= ax + 16, outB = b < by || b >= by + 16, straight = outA !== outB;
        const da = a < ax ? ax - a - 1 : a >= ax + 16 ? a - ax - 16 : 0, db = b < by ? by - b - 1 : b >= by + 16 ? b - by - 16 : 0;
        const d = Math.max(da, db);
        if (d < r || (d === r && straight && !straightWon)) { r = d; straightWon = straight; wax = ax; wby = by; if (straight ? outA : da >= db) { side = a < ax ? 1 : 0; at = a < ax ? ax - 1 : ax + 16; } else { side = b < by ? 3 : 2; at = b < by ? by - 1 : by + 16; } }
    }
    if (GHP && !GHP.h2) return ghRugPx(r, X, Y, dx, dy);
    /* the corners: cut ones move the edge in, square ones have the rosette. A cut runs its whole border (RUG_BORDER deep) to where it meets
       the straight edges' border, nearer stripe winning: it stopped 12 rows in (u + v < 40), so below that the uncut corner's border came back
       as stray light lines across the rug that ran into nothing (14 Nov 2026, his). */
    let cn = F.cornerNear.get(key); if (!cn) { cn = F.corners.filter(c => Math.abs(c.A - TX * 16) < 80 && Math.abs(c.B - TY * 16) < 80); F.cornerNear.set(key, cn); }
    for (const c of cn) {
        const u = c.sa * (a - c.A), v = c.sb * (b - c.B); if (u < 0 || v < 0) continue;
        /* measured from the unrounded point, so the cut edge is a clean line and not every other pixel; one stripe of the border to each pixel row (a flat cut) or column (an upright one), as the straight edges have, so none is skipped (8 Nov: "distorted") */
        if (c.cut) { const fa = X * 16 + (dx + 2 * dy) / 2, fb = Y * 16 + (2 * dy - dx) / 2, w2 = c.sa * (fa - c.A) + c.sb * (fb - c.B) + (c.sa < 0 ? 1 : 0) + (c.sb < 0 ? 1 : 0), d = c.flat ? (w2 - 16) / 2 : (w2 - 16); if (d < 0) return null; if (d < r && d < RUG_BORDER) r = Math.floor(d); }
        /* the band either side of the corner's middle line is measured from the unrounded point: on the left and right corners the
           rounded a + b is one less on every other pixel, so the band's last row came half medallion, half edge, a speckle (15 Nov 2026) */
        else if (!c.small && u >= 1 && v >= 1 && u <= ROSETTE_ZONE && v <= ROSETTE_ZONE && Math.abs(c.sa * (X * 16 + (dx + 2 * dy) / 2 - c.A) - c.sb * (Y * 16 + (2 * dy - dx) / 2 - c.B)) <= ROSETTE_HALF && r >= 1) { const p = rosetteAt(c, (X - Y) * 16 + dx, (X + Y) * 8 + dy); if (p) return p; }
    }
    /* THE FIELD IS ONE WEAVE (16 Nov 2026, his: "middle weave pattern bug" and "strange diagonal line in the weave pattern, dark line
       through the weave pattern - this appears around the hallways"). Inside the border it was drawn two ways: the client's edge pixels and
       the border's own colours by distance from the nearest edge for the first rows, the client's weave (RUG.at, fixed to the floor) past
       that. The two never lined up, so a wide rug had rectangles of a different texture in its middle, and where the nearest edge changed
       over (along a join's diagonal, or up the middle) the distance-drawn rows turned a corner: a dark diagonal line. Now everything from
       the field's first row in is RUG.at, which has no edge to be out of step with.
       A narrow rug's border gives way to the weave (rugDepth, above): its field starts nearer the edge. */
    let fieldFrom = RUG_BORDER;
    if (r < RUG_BORDER) { const dp = rugDepth(F, TX, TY, key, near); if (dp) fieldFrom = dp[(b - TY * 16) * 16 + (a - TX * 16)]; }
    if (r >= fieldFrom) return F.along.get(key) ? RUG.at(68 + (((b % 32) + 32) % 32), RUG.core + (((a % 16) + 16) % 16)) : RUG.at(68 + (((a % 32) + 32) % 32), RUG.core + (((b % 16) + 16) % 16));
    /* AN INSIDE CORNER IS ONE ARM MIRRORED (16 Nov 2026, his: "rug corner lines aren't aligned", Floor 1 41,24). Where the nearest floor is the
       square diagonally across an inside corner, the two arms of the border are copied from two different pieces of the client's art, and the
       pixel row (or column) along the corner's middle line came out a jumble of both: every stripe kinked there. The arms already mirror each
       other about the line half a pixel before the corner's middle, so only that middle line is wrong: it takes the pixel beside it on the
       near side (above, for a corner pointing left or right; left, for one pointing up or down), and one stripe meets the same stripe.
       (Mirroring the whole far half was tried: away from the corner the two arms' art differs, and it made patches.) */
    if (!mirrored && !straightWon && r < 1e9) {
        const Ac = a < wax ? wax : wax + 16, Bc = b < wby ? wby : wby + 16, sx = (X - Y) * 16 + dx, sy = (X + Y) * 8 + dy, sxc = Ac - Bc, syc = (Ac + Bc) / 2;
        /* (a mirrored point off the rug, or on a cut corner, gives nothing back: then this pixel is drawn as it was) */
        const m = (a < wax) !== (b < wby) ? (sy === syc ? rugFieldAt(F, X, Y, dx, dy - 1, true) : null) : (sx === sxc ? rugFieldAt(F, X, Y, dx - 1, dy, true) : null);
        if (m) return m;
    }
    return (!F.plainEdges && !(F.cutShape && F.cutShape.has(key)) && side >= 0 && edgeAt(side, at, a, b, (X - Y) * 16 + dx, (X + Y) * 8 + dy)) || RUG.ramp[r];
}
/* A straight edge's border, copied from the client's own rug in screen pixels (14 Nov 2026, his: "the thickness of the lines not matching
   the straight rug sprites ... amend the straight rug sprites too"). The border as a list of colours by distance from the edge can't match
   the client's art on all four sides under any rounding (tried: a fifth to a quarter of each side's pixels came out a stripe off), and the
   medallions are the client's pixels, so their lines and the straight ones never quite met. So each straight edge is the same piece the
   corners come from: a low-a or low-b edge is the stretch three tiles along from that piece's top corner, a high one the same turned half
   round, slid to the pixel along the edge two units at a time, which moves no stripe. */
function edgeAt(side, at, a, b, SX, SY) {
    const S = screenCorners(), K = S.kinds[side === 0 || side === 2 ? "1,1" : "-1,-1"]; if (!K) return null;
    const lo = side === 0 || side === 2, onA = side < 2, along = onA ? b : a, base = (onA ? K.B : K.A) + (lo ? 48 : -48);
    const t = base + ((((along - base) % 2) + 2) % 2);
    const da = onA ? (lo ? K.A : K.A) - at : t - a, db = onA ? t - b : K.B - at;
    const p = K.pp(K.k * (SX + da - db) + K.ox, K.k * (SY + (da + db) / 2) + K.oy);
    return p && S.edge(p) ? p : null;
}

/* ---- muted colourways: group -> [hue, sat x, light x] ---- */
const WAYS = {
    oxblood: { label: "Oxblood", carpet: [356, .5, .95], paperA: [18, .38, .92], paperB: [165, .22, .85], wood: [20, .62, .85], parquet: [34, .62, .92] },
    slate: { label: "Slate", carpet: [216, .24, 1.25], paperA: [36, .22, .95], paperB: [214, .2, .85], wood: [24, .4, .72], parquet: [32, .4, .85] },
    sage: { label: "Sage", carpet: [132, .2, 1.2], paperA: [58, .2, 1.0], paperB: [140, .18, .85], wood: [32, .4, .75], parquet: [40, .42, .9] },
    mauve: { label: "Dusty mauve", carpet: [318, .2, 1.25], paperA: [350, .2, 1.0], paperB: [282, .16, .85], wood: [350, .28, .72], parquet: [30, .34, .85] },
    ochre: { label: "Old ochre", carpet: [34, .42, 1.3], paperA: [28, .38, .95], paperB: [72, .16, .85], wood: [28, .55, .78], parquet: [36, .5, .88] },
    teal: { label: "Faded teal", carpet: [184, .26, 1.15], paperA: [168, .14, 1.05], paperB: [196, .2, .8], wood: [26, .32, .65], parquet: [34, .34, .82] },
    clay: { label: "Clay", carpet: [14, .36, 1.25], paperA: [24, .3, 1.02], paperB: [28, .14, .82], wood: [18, .45, .78], parquet: [28, .42, .9] },
    ash: { label: "Ash", carpet: [350, .08, 1.5], paperA: [40, .06, 1.05], paperB: [200, .06, .92], wood: [30, .1, .8], parquet: [40, .1, .85] }
};
const toHsl = ([r, g, b]) => { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; if (mx === mn) return [0, 0, l]; const d = mx - mn, s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn); let h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h * 60, s, l]; };
const fromHsl = ([h, s, l]) => { h = ((h % 360) + 360) % 360 / 360; const f = (p, q, t) => { if (t < 0) t += 1; if (t > 1) t -= 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < .5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; }; if (!s) return [l * 255, l * 255, l * 255].map(Math.round); const q = l < .5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q; return [f(p, q, h + 1 / 3), f(p, q, h), f(p, q, h - 1 / 3)].map(v => Math.round(v * 255)); };
/* A floor's own colour: one pick changes that floor's main colour, and nothing else. The carpet takes it, and so does the wallpaper's
   darker stripe, kept muted so it sits on the wall as the green does. The light stripe, the wood and the parquet stay as they are on the
   standard floor, so every floor still belongs to the same building. */
const REF = { carpet: "730000", paperA: "be5d44", paperB: "38504f", wood: "712f16", parquet: "b2814b" };
const specFor = (group, h, s, l) => { const [, rs, rl] = toHsl(hex(REF[group])); return [h, s / (rs || 1), l / (rl || 1)]; };
const mixHue = (a, b, t) => { const d = ((b - a + 540) % 360) - 180; return a + d * t; };
/* Ash, in the Glukko Arms' colours: smoke-and-aubergine stone for the paper, near-black timber, moss green for the carpet, and a floor of thick dark oak planks */
{
    const aim = (group, code) => { const [h, s, l] = toHsl(hex(code)); return specFor(group, h, s, l); };
    Object.assign(WAYS.ash, { carpet: aim("carpet", "1c2610"), paperA: aim("paperA", "4d4852"), paperB: aim("paperB", "2c2a33"), wood: aim("wood", "2a2320"), parquet: aim("parquet", "3e2711"), planks: true, maxS: .55 });
}
function wayFromColour(code) {
    const [h, s, l] = toHsl(hex(code.replace(/^#/, ""))), base = WAYS.oxblood;
    return {
        label: code, carpet: specFor("carpet", h, s, l),
        paperA: base.paperA, wood: base.wood, parquet: base.parquet,
        paperB: specFor("paperB", h, Math.min(.34, s * .42 + .03), Math.max(.2, Math.min(.31, l * .55 + .08)))
    };
}
/* a wall's own colours, on top of the floor's */
function wayForWall(base, wall) {
    const one = (group, code) => { if (!code) return base[group]; const [h, s, l] = toHsl(hex(code.replace(/^#/, ""))); return specFor(group, h, s, l); };
    return { ...base, paperA: one("paperA", wall.A), paperB: one("paperB", wall.B), wood: one("wood", wall.wood) };
}
/* The ball post's wood takes the floor's own tone on each floor: its hue and depth of colour, a little lighter since the client drew it darker than the floor */
const POST_LIFT = 1.14, floorTint = name => { const way = wayOf(name) || WAYS.oxblood, spec = way.parquet; return c => { if (c[0] + c[1] + c[2] < 20) return null; const [, s, l] = toHsl(c); return fromHsl([spec[0], Math.min(way.maxS || 1, s * spec[1]), Math.min(1, l * spec[2] * POST_LIFT)]); }; };
const wayOf = name => { if (WAYS[name]) return WAYS[name]; if (typeof name === "string" && name.startsWith("hex:")) return (WAYS[name] = wayFromColour(name.slice(4))); return undefined; };
const colours = n => { const im = piece(n), out = new Set(); for (let i = 0; i < im.rgba.length; i += 4) if (im.rgba[i + 3] > 128) out.add((im.rgba[i] << 16) | (im.rgba[i + 1] << 8) | im.rgba[i + 2]); return out; };
const STOOL_CUSHION = new Set([0xd34013, 0x9d2400, 0xe15e36, 0x730000]);
const GROUPS = (() => {
    /* both faces of the wall: the client shades the second face with colours of its own, and any colour left out here
       stays the client's orange on every floor */
    const parquet = colours("floor_plain_tiles"), low = new Set([...colours("wall_lower_left"), ...colours("wall_lower_right")]), wall = new Set([...colours("wall_upper_right_basic"), ...colours("wall_upper_left_basic")]);
    const carpet = new Set([...colours("floor_mat_straight"), ...colours("floor_mat_middle_crossroad")].filter(c => !parquet.has(c)));
    const g = new Map(), hx = c => [(c >> 16) & 255, (c >> 8) & 255, c & 255], num = v => (v[0] << 16) | (v[1] << 8) | v[2];
    for (const c of parquet) if (c) g.set(c, "parquet");
    for (const c of low) if (c) g.set(c, "wood");
    for (const k of ["d0", "d1", "d2", "d3", "d4", "d5", "d6", "d7"]) g.set(num(C[k]), "wood");
    for (const c of wall) { if (!c || g.has(c)) continue; const [h] = toHsl(hx(c)); g.set(c, (h > 55 && h < 240) ? "paperB" : "paperA"); }
    for (const c of carpet) if (c) g.set(c, "carpet");
    for (const h of ["3a0a12", "4c1018", "6e1a14", "510000", "730000", "bc5200", "9d2500"]) g.set(num(hex(h)), "carpet");
    for (const h of ["b2814b", "9e7247"]) g.set(num(hex(h)), "parquet");
    /* the arcade stool's cushion: the chair seat's reds and two of its own, in the carpet's colour on every floor */
    for (const h of ["d34013", "9d2400", "e15e36", "730000"]) g.set(num(hex(h)), "carpet");
    for (const n of ["hw_sofa1_a_0_2_0", "hw_sofa2_a_0_2_0", "hw_sofa3_a_0_2_0", "hw_sofa3_b_0_2_0"]) for (const c of colours(n)) if (c && !g.has(c)) g.set(c, "carpet");
    return g;
})();
function recolour(b, name, box, keep, walls) {
    const W = wayOf(name); if (!W) return;
    const memos = new Map(), memoFor = way => { let q = memos.get(way); if (!q) memos.set(way, q = new Map()); return q; };
    for (let y = box[1]; y < box[3]; y++) for (let x = box[0]; x < box[2]; x++) {
        const p = (y * b.w + x) * 4, c = (b.d[p] << 16) | (b.d[p + 1] << 8) | b.d[p + 2];
        if (keep && keep[y * b.w + x] === c + 1) continue;      // still the piece that keeps its own colours
        const t = walls ? walls.tag[y * b.w + x] : 0, way = t ? walls.ways[t - 1] : W, memo = memoFor(way);
        let m = memo.get(c);
        if (m === undefined) { const g = GROUPS.get(c), spec = g && way[g]; if (spec) { const [, s, l] = toHsl([b.d[p], b.d[p + 1], b.d[p + 2]]); m = fromHsl([spec[0], Math.min(way.maxS || 1, s * spec[1]), Math.min(.92, l * spec[2])]); } else m = null; memo.set(c, m); }
        if (m) { b.d[p] = m[0]; b.d[p + 1] = m[1]; b.d[p + 2] = m[2]; }
    }
}

/* ---- light: only from sources you can see ---- */
const lampKey = (tx, ty) => Math.abs(Math.round(tx * 2) * 31 + Math.round(ty * 2) * 17);
const LIGHTS = {
    day: { label: "Daylight", off: true, amb: [1.1, 1.08, 1.04], lamp: () => null, tiles: 1, px: 1, p: 0 },
    dusk: { label: "Evening", amb: [.52, .41, .38], lamp: () => [1.05, .78, .46], tiles: 7.5, px: 105, p: .95 },
    dawn: { label: "Dawn", amb: [.5, .46, .56], lamp: i => i % 2 ? null : [1.0, .82, .6], tiles: 6.5, px: 95, p: .7 },
    sconces: { label: "Sconces on", amb: [.56, .53, .52], lamp: () => [1.0, .8, .5], tiles: 7.5, px: 105, p: .85 },
    night: { label: "Night lights", amb: [.17, .18, .25], lamp: i => i % 5 === 3 ? null : [1.15, .82, .46], tiles: 7, px: 100, p: 1.25 },
    failing: { label: "Half the bulbs gone", amb: [.2, .19, .22], lamp: i => i % 2 ? null : [1.15, .9, .55], tiles: 8.5, px: 120, p: 1.25 },
    cold: { label: "Cold fluorescent", amb: [.28, .3, .28], lamp: i => i % 4 === 3 ? null : [.72, .9, .82], tiles: 8, px: 110, p: 1.05 },
    gas: { label: "Gaslight", amb: [.16, .13, .12], lamp: i => i % 3 === 2 ? null : [1.25, .68, .28], tiles: 6.5, px: 92, p: 1.35 }
};

/* ---- letters the signs' font hasn't got (15 Nov 2026 scan, renderer 7) ----
   The font is plain ASCII: "café → 2" came out as "caf" and a gap, on a board sized for the whole text. Each sign's words go through
   signText first: an accented letter is drawn as its plain one (é as e), a few others as their usual spelling (ß as ss, curly quotes as
   straight ones, a long dash as -), an arrow as an arrow (the custom sign's own arrow for left and right, turned for up and down, the
   stair sign's diagonal one for the slanted ones), and anything else as "?". Invisible joiners and variation marks are dropped. */
const SIGN_FOLD = { "ß": "ss", "æ": "ae", "Æ": "AE", "œ": "oe", "Œ": "OE", "ø": "o", "Ø": "O", "ł": "l", "Ł": "L", "đ": "d", "Đ": "D", "ð": "d", "Ð": "D", "þ": "th", "Þ": "Th", "ı": "i",
    "‘": "'", "’": "'", "‚": ",", "“": "\"", "”": "\"", "„": "\"", "‐": "-", "‑": "-", "‒": "-", "–": "-", "—": "-", "―": "-", "−": "-", "…": "...",
    "×": "x", "÷": "/", "·": ".", "•": ".", "«": "<<", "»": ">>", "‹": "<", "›": ">", "¡": "!", "¿": "?", " ": " ", " ": " ", " ": " ", "\t": " ", "€": "E", "£": "L", "°": "o", "№": "No" };
const SIGN_ARROW_CH = { right: "", left: "", up: "", down: "", upRight: "", upLeft: "", downRight: "", downLeft: "" };
const SIGN_ARROWS_IN = { "→": "right", "⇒": "right", "➔": "right", "➜": "right", "➡": "right", "⟶": "right", "⇨": "right", "▶": "right", "►": "right",
    "←": "left", "⇐": "left", "⬅": "left", "⟵": "left", "⇦": "left", "◀": "left", "◄": "left", "↑": "up", "⇑": "up", "⬆": "up", "↓": "down", "⇓": "down", "⬇": "down",
    "↗": "upRight", "⬈": "upRight", "↖": "upLeft", "⬉": "upLeft", "↘": "downRight", "⬊": "downRight", "↙": "downLeft", "⬋": "downLeft" };
let signGlyphs = null;
function signArrowGlyphs() {
    if (signGlyphs) return signGlyphs;
    /* a glyph as the font has them: rows top down, its foot on row 10, one blank column before it */
    const glyph = (rows, top) => { const w = rows[0].length, out = []; for (let j = 0; j < 16; j++) { const r = rows[j - top]; out.push("0" + (r ? r.replace(/\./g, "0") : "0".repeat(w)) + "0"); } return { w: w + 2, rows: out }; };
    const flipX = rows => rows.map(r => [...r].reverse().join("")), flipY = rows => [...rows].reverse(), turn = rows => rows[0].split("").map((_, i) => rows.map(r => r[i]).reverse().join(""));      // turn: a quarter turn clockwise
    const R = SIGN_ARROW, D = ARROW;
    signGlyphs = {
        [SIGN_ARROW_CH.right]: glyph(R, 4), [SIGN_ARROW_CH.left]: glyph(flipX(R), 4), [SIGN_ARROW_CH.down]: glyph(turn(R), 2), [SIGN_ARROW_CH.up]: glyph(flipY(turn(R)), 2),
        [SIGN_ARROW_CH.upRight]: glyph(D, 2), [SIGN_ARROW_CH.upLeft]: glyph(flipX(D), 2), [SIGN_ARROW_CH.downRight]: glyph(flipY(D), 2), [SIGN_ARROW_CH.downLeft]: glyph(flipX(flipY(D)), 2)
    };
    return signGlyphs;
}
function signText(s, f) {
    const V = H.VOL[f || "vb"]; let out = "";
    for (const ch of String(s == null ? "" : s)) {
        if (V[ch]) { out += ch; continue; }
        if (SIGN_ARROWS_IN[ch]) { out += SIGN_ARROW_CH[SIGN_ARROWS_IN[ch]]; continue; }
        if (signArrowGlyphs()[ch]) { out += ch; continue; }
        if (SIGN_FOLD[ch] !== undefined) { out += SIGN_FOLD[ch]; continue; }
        const base = ch.normalize("NFD").replace(/[̀-ͯ᪰-᫿᷀-᷿⃐-⃿︠-︯]/g, "");
        if (base && [...base].every(c => V[c])) { out += base; continue; }
        if (/^[​-‏⁠-⁤︀-️\u{e0100}-\u{e01ef}­]$/u.test(ch) || /^[̀-ͯ]$/.test(ch)) continue;      // joiners, variation marks, a soft hyphen
        out += "?";
    }
    return out;
}
const signGlyph = (ch, f) => H.VOL[f || "vb"][ch] || signArrowGlyphs()[ch] || H.VOL[f || "vb"]["?"];
const signTW = (s, f) => { let w = 0; for (const ch of s) w += signGlyph(ch, f).w; return w; };
/* ---- the longest a sign's board may be (15 Nov 2026 scan, renderer 8): a 40-letter sign or a 37-letter floor name made a board over 300 px
   long, through the floor and over doors and other signs. Words that don't fit are cut, with "..." on the end; the board is never wider.
   400, the same limit the sign job (renderer-jobs.js) and the editor put on a door sign's width, so the three agree. */
const SIGN_MAX_W = 400;
function fitSignText(s, maxW, f, measure) {
    measure = measure || (t => signTW(t, f));
    if (measure(s) <= maxW) return s;
    const ch = [...s]; while (ch.length && measure(ch.join("").trimEnd() + "...") > maxW) ch.pop();
    return ch.join("").trimEnd() + "...";
}

/* ---- the iso sign: letters and plate both sheared column by column ---- */
function wrapPx(name, maxW, f) {
    const lines = []; let cur = "";
    for (const word of String(name).split(" ")) {
        const next = cur ? cur + " " + word : word;
        if (cur && signTW(next, f) > maxW) { lines.push(cur); cur = word; } else cur = next;
    }
    if (cur) lines.push(cur);
    return lines;
}
/* the sign crest's colours: a dark-to-bright ramp in the floor's own carpet colour */
function enamel(way) {
    const W = wayOf(way) || WAYS.oxblood, [h, sm, lm] = W.carpet;
    return [[.62, .17], [.56, .27], [.52, .38], [.5, .56]].map(([s, l]) => fromHsl([h, Math.min(1, s * Math.sqrt(sm)), Math.min(.8, l * Math.sqrt(lm))]));
}
function signIso(b, cx, cy, name, o) {
    /* An engraved hotel plaque: mahogany in a double brass frame with cut corners, a screw at each
       end, a little arched crest on top, a shadow on the wall, and letters cut into it. */
    o = o || {};
    const sh = o.alongY ? -1 : 1, f = o.font || "vb", pad = 12, lh = 10;
    name = signText(name, f);
    const lines = o.lines ? o.lines.map(t => signText(t, f)) : (o.w ? wrapPx(name, o.w - pad * 2, f) : H.wrap(name, o.max || 17));
    const widths = lines.map(t => signTW(t, f));
    const tw = Math.max(...widths), PW = Math.min(SIGN_MAX_W, Math.max(tw + pad * 2, 40, o.w || 0)), PH = Math.max(lines.length * lh + 9, o.h || 0);
    const extra = (PH - (lines.length * lh + 9)) >> 1;
    const L = -(PW >> 1), CUT = 4;
    const ink = o.hover ? hex("fff4c8") : (o.ink || hex("f6cf80")), cutInk = hex("170703");
    const wood = o.hover ? [hex("5a2410"), hex("4c1c0c")] : [hex("3a1508"), hex("301006")];
    const put = (u, v, c) => b.set(cx + L + u, cy + sh * Math.floor((L + u) / 2) - v, c);
    const ringOf = (u, v) => { const cu = Math.min(u, PW - 1 - u), cv = Math.min(v, PH - 1 - v); return Math.min(cu, cv, cu + cv - CUT); };
    /* the shadow it throws on the wall, one pixel across and two down */
    for (let u = 0; u < PW; u++) for (let v = 0; v < PH; v++) {
        if (ringOf(u, v) < 0) continue;
        const X = cx + L + u + 1, Y = cy + sh * Math.floor((L + u) / 2) - v + 2;
        if (X >= 0 && Y >= 0 && X < b.w && Y < b.h) { const k = b.get(X, Y); b.set(X, Y, [k[0] * .55, k[1] * .55, k[2] * .55]); }
    }
    /* the crest: a small stepped cap, straight-edged so it sits true on the slant, enamelled in the
       colour of this floor's carpet with a brass stud. Black all round; lit from the left and above. */
    const cm = PW >> 1, E = enamel(o.way);
    const block = (u0, u1, v0, v1) => {
        for (let u = u0; u <= u1; u++) for (let v = v0; v <= v1; v++) {
            const edge = u === u0 || u === u1 || v === v1;
            put(u, v, edge ? C.k : v === v1 - 1 ? E[3] : u === u0 + 1 ? E[2] : u === u1 - 1 ? E[0] : E[1]);
        }
    };
    block(cm - 9, cm + 9, PH - 1, PH + 3);                                                        // the lower step
    block(cm - 5, cm + 5, PH + 2, PH + 6);                                                        // the upper step
    /* the stud */
    put(cm - 1, PH + 1, C.b1); put(cm + 1, PH + 1, C.b1); put(cm, PH + 2, C.b1); put(cm, PH, C.b1);
    put(cm, PH + 1, hex("ffe7a8"));
    /* the plaque */
    for (let u = 0; u < PW; u++) for (let v = 0; v < PH; v++) {
        const r = ringOf(u, v);
        if (r < 0) continue;
        let c;
        if (r === 0) c = C.k;
        else if (r === 1) { const lit = (v > PH / 2) || u < 3; c = lit ? hex("ffe7a8") : C.b1; }
        else if (r === 2) c = C.b2;
        else if (r === 3) c = C.k;
        else c = wood[(u + (v >> 1)) % 9 === 0 ? 1 : 0];
        put(u, v, c);
    }
    /* a thin engraved line just inside */
    for (let u = 6; u < PW - 6; u++) { put(u, 5, wood[1]); put(u, PH - 6, hex("5e2c14")); }
    /* a screw at each end */
    for (const su of [7, PW - 8]) {
        const sv = PH >> 1;
        for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { if (i * i + j * j > 5) continue; put(su + i, sv + j, i * i + j * j > 3 ? C.k : (i + j < 0 ? C.b4 : C.b2)); }
        put(su - 1, sv + 1, C.b1); put(su + 1, sv - 1, C.b1); put(su, sv, C.b1);
    }
    /* letters, with the dark of the cut under each */
    lines.forEach((ln, li) => {
        let U = -(widths[li] >> 1);
        const topV = PH - 7 - li * lh - extra;
        for (const ch of ln) {
            const g = signGlyph(ch, f);
            g.rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] === "1") { const col = U + i - 1, Y = cy + sh * Math.floor(col / 2) - topV + (j - 3); b.set(cx + col, Y + 1, cutInk); } });
            g.rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] === "1") { const col = U + i - 1, Y = cy + sh * Math.floor(col / 2) - topV + (j - 3); b.set(cx + col, Y, ink); } });
            U += g.w;
        }
    });
}

/* ---- the sign at the foot of a staircase ----
   A mahogany plaque in a brass frame, hanging on two chains from an iron arm, standing straight out from the wall: "Floor 1"
   and an arrow pointing diagonally up towards the stairs. Its face runs along the map's y, so it climbs to the right. (ax, ay) is
   the point on the wall at floor level. The size is worked out so the text and arrow always have a clear margin inside the frame;
   editor.js does the same sums to know where it is. */
const PLAQUE = { h: 66, off: 3, H: 30, frame: 2, pad: 4, textFloor: 6, arrowFloor: 16, wordGap: 4 };
const ARROW = ["...111111", "....11111", ".....1111", "....11111", "...111.11", "..111...1", ".111.....", "111......", "11......."];
/* a stair sign's words as it draws them: the font's letters (signText), cut to fit the longest board (SIGN_MAX_W) */
const plaqueTW = name => { const words = String(name).split(" "); return words.reduce((a, t) => a + signTW(t, "vb"), 0) + (words.length - 1) * PLAQUE.wordGap; };
const plaqueName = name => fitSignText(signText(name, "vb"), SIGN_MAX_W - 2 * (PLAQUE.frame + PLAQUE.pad), "vb", plaqueTW);
function plaqueWidth(name) {
    return Math.min(SIGN_MAX_W, Math.max(50, plaqueTW(plaqueName(name)) + 2 * (PLAQUE.frame + PLAQUE.pad)));
}
/* His pole for the stair signs (14 Nov 2026). Worked out once: where his Floor 2 sign sits against the code's own board (matched pixel for
   pixel), so each of his pole's pixels is known from the wall point. Stretched for other widths the way he drew The Basement's: the wall end
   (plate, curl, near hook) stays, the far end (hook, ball) moves out along the rod's 2:1 slope by an even number of columns, and the rod between
   repeats its own two-column step */
const POLE_REF = "Floor 2", POLE_SPLIT = [14, 49], POLE_EDGE = hex("5c3c30");
let stairPole;
function stairPoleArt() {
    if (stairPole !== undefined) return stairPole; stairPole = null;
    let pole, sign; const P = require("path");
    try { pole = H_readPng(P.join(__dirname, "../art/signs/stair-sign-floor-2-pole.png")); sign = H_readPng(P.join(__dirname, "../art/signs/stair-sign-floor-2.png")); } catch (e) { return null; }
    const draw = bg => { const b = new Buf(400, 400, bg); stairPlaque(b, 300, 300, POLE_REF, { boardOnly: true }); return b; };
    const A = draw("ff00ff"), B = draw("00ffff"), mine = (X, Y) => { if (X < 0 || Y < 0 || X >= 400 || Y >= 400) return null; const p = (Y * 400 + X) * 4; return A.d[p] === B.d[p] && A.d[p + 1] === B.d[p + 1] && A.d[p + 2] === B.d[p + 2] ? [A.d[p], A.d[p + 1], A.d[p + 2]] : null; };
    const solid = (im, i, j) => im.rgba[(j * im.w + i) * 4 + 3] >= 128, col = (im, i, j) => { const q = (j * im.w + i) * 4; return [im.rgba[q], im.rgba[q + 1], im.rgba[q + 2]]; };
    let best = null;
    for (let oy = 120; oy <= 330; oy++) for (let ox = 120; ox <= 330; ox++) {
        let hit = 0, n = 0;
        for (let j = 0; j < sign.h; j += 2) for (let i = 0; i < sign.w; i += 2) { if (!solid(sign, i, j) || solid(pole, i, j)) continue; n++; const m = mine(i + ox, j + oy), c = col(sign, i, j); if (m && m[0] === c[0] && m[1] === c[1] && m[2] === c[2]) hit++; }
        if (n && (!best || hit > best.hit)) best = { hit, ox, oy };
    }
    if (!best) return null;
    const px = [];
    for (let j = 0; j < pole.h; j++) for (let i = 0; i < pole.w; i++) if (solid(pole, i, j)) px.push([i, j, col(pole, i, j)]);
    return (stairPole = { px, dx: best.ox - 300, dy: best.oy - 300, wRef: plaqueWidth(POLE_REF) });
}
function drawStairPole(b, ax, ay, Wd, P) {
    /* the far end moves out by an even number of columns (so the rod keeps its step), keeping the ball 3 or 4 pixels past the board, as on his Floor 2 */
    const diff = Wd - P.wRef, D = diff - (diff & 1), [m0, m1] = POLE_SPLIT, put = (i, j, c) => b.set(ax + P.dx + i, ay + P.dy + j, c);
    for (const [i, j, c] of P.px) {
        if (i > m1) put(i, j, c);                                      // the wall end
        else if (i < m0) put(i - D, j + D / 2, c);                     // the far end, moved out along the rod
    }
    /* the rod between, each column from his: the same step two columns along, one row higher */
    const cols = new Map(); for (const [i, j, c] of P.px) if (i >= m0 && i <= m1) { if (!cols.has(i)) cols.set(i, []); cols.get(i).push([j, c]); }
    for (let t = m0 - D; t <= m1; t++) { let src = t, lift = 0; while (src < m0) { src += 2; lift++; } for (const [j, c] of cols.get(src) || []) put(t, j + lift, c); }
}
function stairPlaque(b, ax, ay, name, o) {
    o = o || {};
    const BR = ["7a4a14", "b47a22", "ddaa63", "f2be70", "ffe7a8"].map(hex), WD = ["240a02", "3a1508", "4c1c0c", "5a2410", "7a3a1a", "925030"].map(hex), IRON = ["121016", "26222c", "3c3744", "5a5462"].map(hex);
    const { h, off, H: Hd, textFloor, arrowFloor, wordGap } = PLAQUE, Wd = plaqueWidth(name), L = ax - off - Wd, B = ay - h + Math.floor((Wd + off) / 2);
    const at = (s, t) => [L + s, B - Math.floor(s / 2) - t], put = (s, t, c) => { const q = at(s, t); b.set(q[0], q[1], c); };
    /* a shape, then a black line round the outside of it */
    const outlined = draw => {
        const seen = new Map(), mark = (x, y, c) => { if (x >= 0 && y >= 0 && x < b.w && y < b.h) seen.set(y * b.w + x, c); };
        draw(mark);
        for (const i of seen.keys()) { const x = i % b.w, y = (i / b.w) | 0; for (const [p, q] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!seen.has((y + q) * b.w + x + p)) b.set(x + p, y + q, C.k); }
        for (const [i, c] of seen) b.set(i % b.w, (i / b.w) | 0, c);
    };
    /* his pole (14 Nov 2026, art/signs/stair-sign-floor-2-pole.png): one rod on the sign, a hook at each end, a ball tip, drawn over the sign
       after it; the code's own arm and chains only if his picture is missing */
    const pole = o.boardOnly ? null : stairPoleArt();
    if (!pole && !o.boardOnly) {
        /* the arm, level with the wall's slope going out, a little scroll under it, and a brass plate on the wall */
        const armH = h + Hd + 8, len = Wd + off + 2;
        outlined(mark => {
            for (let t = -6; t <= 6; t++) for (const u of [-1, 0, 1]) mark(ax + u, ay - armH - t + Math.floor(u / 2), u < 0 ? BR[3] : u ? BR[1] : BR[2]);
            for (let u = 0; u <= len; u++) { const y = ay - armH + Math.floor(u / 2); mark(ax - u, y, IRON[2]); mark(ax - u, y - 1, IRON[3]); }
            for (let a = 0; a < 44; a++) { const th = a / 44 * Math.PI * 1.5, r = 6 * (1 - a / 66); mark(Math.round(ax - 9 + Math.cos(th) * r), Math.round(ay - armH + 9 - Math.sin(th) * r), IRON[2]); }
            const e = [ax - len, ay - armH + Math.floor(len / 2) - 1]; for (const [p, q] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]) mark(e[0] + p, e[1] + q, BR[3]);
        });
        /* two chains */
        for (const sc of [6, Wd - 7]) { const top = at(sc, Hd), armY = ay - armH + Math.floor((ax - top[0]) / 2) + 1; for (let y = armY; y < top[1]; y++) b.set(top[0], y, (y - armY) % 3 === 2 ? BR[0] : BR[2]); }
    }
    /* the plaque, with its top edge and outer end showing */
    outlined(mark => {
        const set = (s, t, c) => { const q = at(s, t); mark(q[0], q[1], c); };
        for (let d = 1; d <= 2; d++) {
            for (let s = 0; s < Wd; s++) { const q = at(s, Hd - 1); mark(q[0] - d, q[1] - Math.ceil(d / 2), pole ? POLE_EDGE : WD[5]); }      // his darker top edge under his rod
            for (let t = 0; t < Hd; t++) { const q = at(0, t); mark(q[0] - d, q[1] - Math.ceil(d / 2), WD[1]); }
        }
        for (let s = 0; s < Wd; s++) for (let t = 0; t < Hd; t++) { const r = Math.min(s, Wd - 1 - s, t, Hd - 1 - t); set(s, t, r === 0 ? BR[t > Hd / 2 ? 3 : 1] : r === 1 ? BR[0] : WD[(s + (t >> 1)) % 9 ? 1 : 2]); }
    });
    const ink = hex("f6cf80"), cut = hex("170703");
    /* the arrow, centred, pointing the way the stairs climb */
    const a0 = (Wd - 9) >> 1;
    for (const [dt, c] of [[-1, cut], [0, ink]]) ARROW.forEach((row, j) => { for (let i = 0; i < 9; i++) if (row[i] === "1") put(a0 + i, arrowFloor + 8 - j + dt, c); });
    /* the words, on their baseline: each letter's picture has blank rows above, and its foot at row 10 */
    const shown = plaqueName(name), words = shown.split(" "), tw = plaqueTW(shown);
    let U = (Wd - tw) >> 1;
    for (const word of words) {
        for (const ch of word) {
            const g = signGlyph(ch, "vb");
            for (const [dt, c] of [[-1, cut], [0, ink]]) g.rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] === "1") put(U + i, textFloor + 10 - j + dt, c); });
            U += g.w;
        }
        U += wordGap;
    }
    if (pole) drawStairPole(b, ax, ay, Wd, pole);
}

/* ---- a sign with your own words (8 Nov 2026, the owner's: "a custom placeable version of the lost property sign, where i can type the
   text for it and choose if i want it to have an arrow, and whether the arrow is wrapped onto a new line ... the ability for the sign to be
   smaller in height, to cleanly display just one line of text (and option to allow arrow on that same line too)").
   The Lost Property sign's own plaque, arm and chains (stairPlaque's), standing straight out from the wall, drawn here so its words can be
   anything. A wall item { k: "i_custsign", text, arrow: "" | "left" | "right", arrowSame, oneLine }: up to two lines of text (a new line
   in text, or "|"), or one on the smaller sign; the arrow on a line of its own, or beside the words. Drawn into its own canvas, anchored
   where the wall item hangs, as make-ideas-art.js's signOut is: the face runs out to the right, and an x wall has it mirrored. */
const SIGN_ARROW = ["....1....", "....11...", "1111111..", "11111111.", "1111111..", "....11...", "....1...."];
/* the Lost Property sign drawn as one of these hangs where its old picture did (its heights in the map were set against that) */
const LP_SIGN_UP = 0;
function customSign(it, mirrored) {
    const one = !!it.oneLine, arrow = it.arrow === "left" || it.arrow === "right" ? it.arrow : "", same = !!arrow && (one || !!it.arrowSame);
    let lines = String(it.text || "Your words").split(/\n|\|/).map(t => signText(t.trim(), "vb").trim()).filter(Boolean); if (!lines.length) lines = [" "];
    lines = one ? [lines.join(" ")] : lines.slice(0, arrow && !same ? 1 : 2);
    const AW = 9, GAP = 4, pad = 6;
    /* each line cut to the longest board (SIGN_MAX_W), its arrow included */
    lines = lines.map(t => fitSignText(t, SIGN_MAX_W - 2 * pad - (same ? AW + GAP : 0), "vb"));
    const rows = arrow && !same ? [...lines, "\u0000arrow"] : lines;
    const lineW = t => t === "\u0000arrow" ? AW : signTW(t, "vb") + (same ? AW + GAP : 0);
    const Wd = Math.min(SIGN_MAX_W, Math.max(50, Math.max(...rows.map(lineW)) + 2 * pad)), Hd = rows.length > 1 ? 30 : 18, floors = rows.length > 1 ? [17, 4] : [5];
    const CW = Wd + 40, CH = Hd + 110, ax = 10, ay = CH - 4, b = new Buf(CW, CH);
    for (let i = 0; i < b.d.length; i += 4) b.d[i + 3] = 0;
    const cv = { w: CW, h: CH, set: (x, y, c) => { const X = 2 * ax - x; if (X < 0 || y < 0 || X >= CW || y >= CH) return; const q = (y * CW + X) * 4; b.d[q] = c[0]; b.d[q + 1] = c[1]; b.d[q + 2] = c[2]; b.d[q + 3] = 255; }, get: (x, y) => { const X = 2 * ax - x, q = (y * CW + X) * 4; return [b.d[q], b.d[q + 1], b.d[q + 2]]; } };
    /* the plaque, arm and chains, from stairPlaque with no words of its own */
    const BR = ["7a4a14", "b47a22", "ddaa63", "f2be70", "ffe7a8"].map(hex), WD = ["240a02", "3a1508", "4c1c0c", "5a2410", "7a3a1a", "925030"].map(hex), IRON = ["121016", "26222c", "3c3744", "5a5462"].map(hex);
    const { h, off } = PLAQUE, L0 = ax - off - Wd, B = ay - h + Math.floor((Wd + off) / 2);
    const at = (s2, t) => [L0 + s2, B - Math.floor(s2 / 2) - t];
    const outlined = draw => { const seen = new Map(), mark = (x, y, c) => { if (x >= -CW && y >= 0 && x < 2 * CW && y < CH) seen.set(y * 4 * CW + (x + CW), c); }; draw(mark); const has = (x, y) => seen.has(y * 4 * CW + (x + CW));
        for (const k of seen.keys()) { const x = (k % (4 * CW)) - CW, y = Math.floor(k / (4 * CW)); for (const [p, q] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!has(x + p, y + q)) cv.set(x + p, y + q, C.k); }
        for (const [k, c] of seen) cv.set((k % (4 * CW)) - CW, Math.floor(k / (4 * CW)), c); };
    /* his pole (14 Nov 2026), as on the stair signs, sitting on this board's top edge (a one-line sign is lower than a stair sign's 30) */
    const pole = stairPoleArt();
    if (!pole) {
        const armH = h + Hd + 8, len = Wd + off + 2;
        outlined(mark => {
            for (let t = -6; t <= 6; t++) for (const u of [-1, 0, 1]) mark(ax + u, ay - armH - t + Math.floor(u / 2), u < 0 ? BR[3] : u ? BR[1] : BR[2]);
            for (let u = 0; u <= len; u++) { const y = ay - armH + Math.floor(u / 2); mark(ax - u, y, IRON[2]); mark(ax - u, y - 1, IRON[3]); }
            for (let a = 0; a < 44; a++) { const th = a / 44 * Math.PI * 1.5, r = 6 * (1 - a / 66); mark(Math.round(ax - 9 + Math.cos(th) * r), Math.round(ay - armH + 9 - Math.sin(th) * r), IRON[2]); }
            const e = [ax - len, ay - armH + Math.floor(len / 2) - 1]; for (const [p, q] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]) mark(e[0] + p, e[1] + q, BR[3]);
        });
        for (const sc of [6, Wd - 7]) { const top = at(sc, Hd), armY = ay - armH + Math.floor((ax - top[0]) / 2) + 1; for (let y = armY; y < top[1]; y++) cv.set(top[0], y, (y - armY) % 3 === 2 ? BR[0] : BR[2]); }
    }
    outlined(mark => {
        const set = (s2, t, c) => { const q = at(s2, t); mark(q[0], q[1], c); };
        for (let d = 1; d <= 2; d++) { for (let s2 = 0; s2 < Wd; s2++) { const q = at(s2, Hd - 1); mark(q[0] - d, q[1] - Math.ceil(d / 2), pole ? POLE_EDGE : WD[5]); } for (let t = 0; t < Hd; t++) { const q = at(0, t); mark(q[0] - d, q[1] - Math.ceil(d / 2), WD[1]); } }
        for (let s2 = 0; s2 < Wd; s2++) for (let t = 0; t < Hd; t++) { const r = Math.min(s2, Wd - 1 - s2, t, Hd - 1 - t); set(s2, t, r === 0 ? BR[t > Hd / 2 ? 3 : 1] : r === 1 ? BR[0] : WD[(s2 + (t >> 1)) % 9 ? 1 : 2]); }
    });
    /* the words and the arrow, read from the free end in, cut into the wood */
    /* on an x wall the whole sign is flipped, so the words are written the other way first, as signOut does */
    const ink = hex("f6cf80"), cut = hex("170703"), put = (v, t, c) => { const s2 = mirrored ? v : Wd - 1 - v, q = at(s2, t); cv.set(q[0], q[1], c); };
    const arrowAt = (U, floor) => { for (const [dt, c] of [[-1, cut], [0, ink]]) SIGN_ARROW.forEach((row, j) => { for (let i = 0; i < AW; i++) { const k = arrow === "left" ? AW - 1 - i : i; if (row[k] === "1") put(U + i, floor + 7 - j + dt, c); } }); };
    rows.forEach((row, n) => {
        const floor = floors[n], w0 = lineW(row); let U = (Wd - w0) >> 1;
        if (row === "\u0000arrow") { arrowAt(U, floor); return; }
        if (same && arrow === "left") { arrowAt(U, floor); U += AW + GAP; }
        for (const ch of row) { const g = signGlyph(ch, "vb"); for (const [dt, c] of [[-1, cut], [0, ink]]) g.rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] === "1") put(U + i, floor + 10 - j + dt, c); }); U += g.w; }
        if (same && arrow === "right") arrowAt(U + GAP, floor);
    });
    if (pole) drawStairPole(cv, ax, ay + (29 - Hd), Wd, pole);      // over the sign, as his picture has it
    return { w: CW, h: CH, rgba: b.d, ax, ay };
}
const customSignMemo = new Map();
/* ---- scribbles (28 Nov 2026, his: "short pieces of text in chalk or pen or pencil ... like when people write crap over walls in
   classrooms or toilets") ----
   Words written straight on the wall, a line or two, in Habbo's small Volter (v), or a tiny hand for initials and dates. Each letter
   leans a pixel at its top, the line tilts a little, letters bob and space unevenly (the same every time: seeded by the item), and the
   pen's colour is laid over the wall as a tint, so the wall's colouring comes first and the lamps after, as on any wall. Until 29 Nov each
   letter was stepped down the wall as a flat block; now the letters are sheared onto the wall's plane column by column (scrawlPixels). */
const SCRAWL_PENS = {
    chalk: { c: [242, 239, 228], a: [.65, .95], drop: .14, halo: .25 }, biro: { c: [39, 65, 184], a: [.8, .95], drop: .03 },
    pencil: { c: [52, 51, 58], a: [.55, .75], drop: .08 }, felt: { c: [23, 21, 28], a: [.9, 1], drop: 0, thick: true },
    red: { c: [200, 32, 42], a: [.85, 1], drop: .02 }, green: { c: [31, 138, 58], a: [.85, 1], drop: .02 }, tippex: { c: [251, 251, 246], a: [.95, 1], drop: 0, thick: true }
};
/* the tiny hand: rows 0-1 ascender, 2-5 body, 6 descender; capitals and digits are the half-scale signs' 3x5 (hw.js F3), on the body's foot */
const SCRAWL_LOW = {
    a: ["...", "...", ".##", "#.#", "#.#", ".##", "..."], b: ["#..", "#..", "##.", "#.#", "#.#", "##.", "..."], c: ["..", "..", ".#", "#.", "#.", ".#", ".."],
    d: ["..#", "..#", ".##", "#.#", "#.#", ".##", "..."], e: ["...", "...", ".#.", "###", "#..", ".##", "..."], f: [".#", "#.", "##", "#.", "#.", "#.", ".."],
    g: ["...", "...", ".##", "#.#", ".##", "..#", "##."], h: ["#..", "#..", "##.", "#.#", "#.#", "#.#", "..."], i: [".", "#", ".", "#", "#", "#", "."],
    j: [".#", "..", ".#", ".#", ".#", ".#", "#."], k: ["#..", "#..", "#.#", "##.", "#.#", "#.#", "..."], l: ["#", "#", "#", "#", "#", "#", "."],
    m: [".....", ".....", "####.", "#.#.#", "#.#.#", "#.#.#", "....."], n: ["...", "...", "##.", "#.#", "#.#", "#.#", "..."], o: ["...", "...", ".#.", "#.#", "#.#", ".#.", "..."],
    p: ["...", "...", "##.", "#.#", "##.", "#..", "#.."], q: ["...", "...", ".##", "#.#", ".##", "..#", "..#"], r: ["..", "..", "#.", "##", "#.", "#.", ".."],
    s: ["...", "...", ".##", "#..", "..#", "##.", "..."], t: ["#.", "#.", "##", "#.", "#.", ".#", ".."], u: ["...", "...", "#.#", "#.#", "#.#", ".##", "..."],
    v: ["...", "...", "#.#", "#.#", "#.#", ".#.", "..."], w: [".....", ".....", "#...#", "#.#.#", "#.#.#", ".#.#.", "....."], x: ["...", "...", "#.#", ".#.", ".#.", "#.#", "..."],
    y: ["...", "...", "#.#", "#.#", ".##", "..#", "##."], z: ["...", "...", "###", ".#.", "#..", "###", "..."], "+": ["...", "...", ".#.", "###", ".#.", "...", "..."],
    ":": [".", ".", "#", ".", "#", ".", "."], "/": ["..#", "..#", ".#.", ".#.", "#..", "#..", "..."], "&": ["...", ".#.", "#.#", ".#.", "#.#", ".##", "..."]
};
/* 29 Nov 2026: round letters a pixel wider, so their holes survive the wall's slope (3 wide, an a, p or s closed up into a blot) */
Object.assign(SCRAWL_LOW, {
    a: ["....", "....", ".###", "#..#", "#..#", ".###", "...."], b: ["#...", "#...", "###.", "#..#", "#..#", "###.", "...."], d: ["...#", "...#", ".###", "#..#", "#..#", ".###", "...."],
    e: ["....", "....", ".##.", "####", "#...", ".###", "...."], g: ["....", "....", ".###", "#..#", ".###", "...#", ".##."], o: ["....", "....", ".##.", "#..#", "#..#", ".##.", "...."],
    p: ["....", "....", "###.", "#..#", "#..#", "###.", "#..."], q: ["....", "....", ".###", "#..#", "#..#", ".###", "...#"], s: ["....", ".##.", "#...", ".##.", "...#", "###.", "...."],
    k: ["#...", "#...", "#..#", "#.#.", "###.", "#..#", "...."], t: [".#.", ".#.", "###", ".#.", ".#.", "..#", "..."]
});
const scrawlGlyph = (ch, tiny) => {
    if (tiny) {
        /* two pixels between tiny letters (29 Nov): on the wall's slope a one-pixel gap closes up corner to corner */
        if (SCRAWL_LOW[ch]) return { rows: SCRAWL_LOW[ch], adv: SCRAWL_LOW[ch][0].length + 2, top: 2 };
        /* capitals and digits: the 3x5 ones (hw.js F3) came out as blots once on the wall's slope (29 Nov, his "letters look broken"), so
           they are Volter's, sat on the tiny hand's baseline: initials and dates stay clear */
        const V = H.VOL.v, g = V[ch] || V["?"];
        return { rows: g.rows.slice(2, 14).map(r => r.slice(0, g.w).replace(/0/g, ".").replace(/1/g, "#")), adv: g.w + 1, top: 4, y0: -3 };
    }
    const V = H.VOL.v, g = V[ch] || V["?"];
    /* top: the rows that lean, those above the small letters' height (29 Nov: leaning the top of an e or an a as well, on the wall's slope, made them blots) */
    return { rows: g.rows.slice(2, 14).map(r => r.slice(0, g.w).replace(/0/g, ".").replace(/1/g, "#")), adv: g.w, top: 4 };
};
const SCRAWL_MAX = 40;      // letters on a line (the editor keeps to this too)
/* the lines as drawn: one or two, the font's letters only (signText), each cut to SCRAWL_MAX */
const scrawlLines = text => { const L = String(text == null ? "" : text).split(/\n|\|/).map(t => signText(t.trim(), "v").replace(/\s+/g, " ").trim()).filter(Boolean).slice(0, 2).map(t => [...t].slice(0, SCRAWL_MAX).join("")); return L.length ? L : ["Frank woz ere"]; };
/* its pixels, from the item's middle: [dx, dy, alpha 0-1], and the pen's colour. axis "x": a wall running down to the right on screen; "y": up to the right */
const scrawlMemo = new Map();
/* the pen's strength when the item doesn't say (it.opacity, 1-100): its strongest pixels, as every scribble was drawn before 29 Nov */
const scrawlOpacity = it => { const P = SCRAWL_PENS[it.pen] || SCRAWL_PENS.chalk, o = Math.round(+it.opacity); return o >= 1 && o <= 100 ? o : Math.round(P.a[1] * 100); };
/* 29 Nov 2026 (his: "doesn't look like it's orientated correctly as if it's written on a wall ... letters look broken"): written ON the
   wall now, as the wall signs' words are (customSign's at()): every column of every letter steps 1px down the wall for each 2px along,
   so the baseline and the letters follow the wall's plane; the slope (tilt) only bends that a little. Where the step lands between two
   pixels of a diagonal stroke, one pixel is added between them, so no stroke comes apart. Chalk and pencil show their grain as fainter
   pixels, never missing ones, and chalk's dust only falls beside the small letters, never the tiny ones. */
function scrawlPixels(it) {
    const tiny = it.size === "tiny", pen = SCRAWL_PENS[it.pen] ? it.pen : "chalk", tilt = Math.max(-2, Math.min(2, Math.round(+it.tilt || 0))), lean = it.lean === false ? 0 : 1, sgn = it.axis === "y" ? -1 : 1, lines = scrawlLines(it.text);
    const P = SCRAWL_PENS[pen], op = scrawlOpacity(it), mul = op / 100 / P.a[1];
    const look = JSON.stringify([lines, pen, tilt, lean, tiny, sgn]), key = look + op; if (scrawlMemo.has(key)) return scrawlMemo.get(key);
    let seed = 7; for (const ch of look) seed = (seed * 31 + ch.charCodeAt(0)) % 2147483646; seed = seed || 1;      // the grain is the same at every opacity
    const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    /* how far down (+) the wall a column u is: 1 in 2 along the wall's own slope, less or more with the tilt; never more than 1 between neighbours */
    const off = u => sgn * Math.floor(u * (.5 - sgn * tilt * .05));
    const LH = tiny ? 9 : 12, pts = new Map(), put = (u, v, a) => { const k = u + "," + v; const was = pts.get(k); if (!was || was[2] < a) pts.set(k, [u, v, a]); };
    let W = 1;
    lines.forEach((line, li) => {
        let x = 0, bob = 0;
        for (const ch of line) {
            if (ch === " ") { x += (tiny ? 2 : 3) + (rnd() < .3 ? 1 : 0); continue; }
            if (rnd() < .15) bob = Math.max(-1, Math.min(1, bob + (rnd() < .5 ? -1 : 1)));
            const G = scrawlGlyph(ch, tiny), cells = new Map(), cell = (c, r, a) => { const k = c + "," + r, was = cells.get(k); if (was === undefined || was < a) cells.set(k, a); };
            /* the letter flat first: its lean (the top leans a pixel on), the grain, a fat pen's second pixel */
            G.rows.forEach((row, r) => { for (let c = 0; c < row.length; c++) {
                if (row[c] !== "#") continue;
                let a = P.a[0] + rnd() * (P.a[1] - P.a[0]); if (rnd() < (P.drop || 0)) a *= .6;
                const gc = c + (r < G.top ? lean : 0), gr = r + (G.y0 || 0); cell(gc, gr, a); if (P.thick && !tiny) cell(gc + 1, gr, a * .8);      // a fat pen's letters this small are a blot
            } });
            /* then onto the wall, column by column. Where the steps fall inside the letter is picked per letter (it moves the letter at most
               a pixel): the way that leaves fewest diagonal strokes pulled apart or squashed flat */
            const top = li * LH + bob, list = [...cells].map(([k, a]) => { const [c, r] = k.split(",").map(Number); return [c, r, a]; });
            const hurt = o => { let n = 0; for (const [c, r] of list) for (const dr of [-1, 1]) if (cells.has((c + 1) + "," + (r + dr))) { const d = dr + o(x + c + 1) - o(x + c); n += Math.abs(d) >= 2 ? 3 : d === 0 ? 1 : 0; } return n; };
            const offA = off, offB = u => sgn * Math.floor(u * (.5 - sgn * tilt * .05) + .5), o = hurt(offB) < hurt(offA) ? offB : offA;
            for (const [c, r, a] of list) {
                const u = x + c, v = top + r + o(u); put(u, v, a); W = Math.max(W, u + 2);
                for (const dr of [-1, 1]) { const b = cells.get((c + 1) + "," + (r + dr)); if (b === undefined) continue; const v1 = top + r + dr + o(u + 1), d = v1 - v; if (Math.abs(d) >= 2) put(u + 1, v1 - Math.sign(d), Math.min(a, b)); }
                if (P.halo && !tiny && rnd() < P.halo * .5) { const hu = u + (rnd() < .5 ? -1 : 1); put(hu, top + r + 1 + o(hu), .2); }      // chalk dust, falling
            }
            x += G.adv + (rnd() < .15 ? 1 : 0);
        }
    });
    const Hh = lines.length * LH, mid = Math.floor(W / 2), out = { c: P.c, pts: [] };
    for (const [u, v, a] of pts.values()) out.pts.push([u - mid, v - Math.floor(Hh / 2) - off(mid), Math.min(1, a * mul)]);
    scrawlMemo.set(key, out); if (scrawlMemo.size > 400) scrawlMemo.delete(scrawlMemo.keys().next().value);      // every version of the words typed is a new one: only the latest are kept (29 Nov scan, renderer)
    return out;
}
/* ---- half-size stairs ---- */
const TR = { run: [hex("510000"), hex("730000")], trim: [hex("bc5200"), hex("9d2500")] };
function treadCol(u, v, wpx) {
    /* u across the flight. Carpet stops one tile short of each side; polished wood outside it. */
    const r = Math.min(u - 16, wpx - 17 - u);
    if (r < 0) return (u === 0 || u === wpx - 1) ? C.k : (u % 3 === 0 ? C.d3 : C.d4);
    if (r < RUG.ramp.length) return RUG.ramp[r];
    return (u % 2) ? TR.run[0] : TR.run[1];
}
/* A flight of stairs, worked out backwards from each pixel: follow the line of sight and take the first
   surface it meets, so treads, risers and the side can't leave gaps or overlap each other. c runs across
   the flight, d along it; it climbs toward -d, a tread half a tile deep and a riser 8px. The carpet goes
   over both tread and riser as one length, so its stripes and border run unbroken up the stairs. */
function carpetTone(c, way) {
    const W = wayOf(way); if (!W) return c;
    const [, s, l] = toHsl(c), spec = W.carpet;
    return fromHsl([spec[0], Math.min(1, s * spec[1]), Math.min(1, l * spec[2])]);
}
/* the rug carried over steps: the floor's carpet colour, or in Hallway II the client's own carpet colours, as the rug beside them has */
const stepCarpet = (c, way) => GHP && GHP.h2 ? h2c(H2_RUG, c) : carpetTone(c, way);
/* A sofa keeps its wood on every floor, and only its cushions take the floor's carpet colour */
const CUSHION = new Set(["9d2400", "7e250a", "d34013", "730000", "330000"].map(h => { const c = hex(h); return (c[0] << 16) | (c[1] << 8) | c[2]; }));
/* The frame shares colours with the cushion, so colour alone can't tell them apart: the cushion is whatever joins up with the seat's own red, inside its black line. */
const cushionMasks = new Map();
function cushionMask(part) {
    let m = cushionMasks.get(part); if (m) return m;
    const im = piece(part), at = (x, y) => { const q = (y * im.w + x) * 4; return im.rgba[q + 3] < 128 ? -1 : (im.rgba[q] << 16) | (im.rgba[q + 1] << 8) | im.rgba[q + 2]; };
    m = new Uint8Array(im.w * im.h); const todo = [];
    for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) if (at(x, y) === 0x9d2400) { m[y * im.w + x] = 1; todo.push([x, y]); }
    while (todo.length) { const [x, y] = todo.pop(); for (const [X, Y] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) { if (X < 0 || Y < 0 || X >= im.w || Y >= im.h || m[Y * im.w + X] || !CUSHION.has(at(X, Y))) continue; m[Y * im.w + X] = 1; todo.push([X, Y]); } }
    cushionMasks.set(part, m); return m;
}
function cushionTint(way) { return (c, part, i, j) => cushionMask(part)[j * piece(part).w + i] ? carpetTone(c, way).map(v => Math.round(v)) : null; }
/* the floor's own colours, darkest to lightest: steps within a floor are made of them, and so take the floor's colour with it */
const PARQUET = [...colours("floor_plain_tiles")].filter(c => c).map(c => [(c >> 16) & 255, (c >> 8) & 255, c & 255]).sort((a, c) => (a[0] + a[1] + a[2]) - (c[0] + c[1] + c[2]));
const pq = t => PARQUET[Math.max(0, Math.min(PARQUET.length - 1, Math.round(t * (PARQUET.length - 1))))], pqAll = pq;
/* a point on the floor's own tile pattern */
const parquetAt = (x, y) => { const X = Math.floor(x), Y = Math.floor(y), fx = x - X, fy = y - Y; return modPx(plain, false, 2 + m4(X), 2 + m4(Y), Math.round((fx - fy) * 16), Math.floor((fx + fy) * 8)) || pq(.6); };
/* A floor of thick planks, one tile wide, running along x with staggered ends: worked out per pixel from where it falls on the floor, so it runs on unbroken from tile to tile.
   Drawn in the floor's own colours, so the colourway tones them like any floor. */
const PLANK_TONES = PARQUET.filter(c => GROUPS.get((c[0] << 16) | (c[1] << 8) | c[2]) === "parquet"), plq = t => PLANK_TONES[Math.max(0, Math.min(PLANK_TONES.length - 1, Math.round(t * (PLANK_TONES.length - 1))))];
const stepTones = (way, tiled = true) => GHP && tiled ? ghStepTones : (wayOf(way) || {}).planks ? t => plq(t * .62) : pqAll;      // the planks sit low in the floor's range, so a step's lit edge has to as well or it glows
const plankHash = (a, b, c) => { let h = Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791); h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; };
const plankAt = (X, Y, dx, dy) => plankAtUnits(X * 32 + 2 * dy + dx, Y * 32 + 2 * dy - dx);
const plankXY = (x, y) => plankAtUnits(Math.floor(x * 32), Math.floor(y * 32));
/* Laid like a brick wall: rows half a tile wide, every plank the same length, and each row's joints exactly halfway along the planks of the rows beside it.
   One thin dark line between planks and nothing else: the body tones stay well clear of the line's, so no grain or shading can sit against it and thicken it. */
const plankAtUnits = (xu, yu) => {
    const W = 16, L = 32 * 3, row = Math.floor(yu / W), ry = ((yu % W) + W) % W;
    const xp = xu + (((row % 2) + 2) % 2 ? L / 2 : 0), n = Math.floor(xp / L), rx = ((xp % L) + L) % L;
    if (ry < 2 || rx < 2) return PLANK_TONES[0];
    const last = PLANK_TONES.length - 1, lo = Math.min(2, last), body = lo + plankHash(row, n, 2) % Math.max(1, Math.min(3, last - lo));
    const g = plankHash(row * 8 + (ry >> 2), n, Math.floor((xp + plankHash(row, ry >> 2, 3) % 40) / 40)) % 9;
    return PLANK_TONES[Math.min(last, g === 0 ? body + 1 : body)];
};
/* A storey is 163px and 20 steps of 8 make 160: the top step takes the difference, so a flight meets the floor above */
const STAIR_TOP = 3;
/* The client's own short flights: each step 4px tall and 6px deep. */
const STEP_R = 4, STEP_D = 6 / 16;
/* The open edge's moulding (and a drop wall's top, and a garland on it) where it slopes down beside small steps: t tiles down the flight from
   its top line, reach the flight's depth. The flight's top tread is level with the floor above, so its first step down is a tread in; the
   moulding runs along the steps' noses (STEP_LIP = one rise over the line through the risers' feet) and starts down at that first step. It
   sat 2px higher, which kept it level half a tread past the top step and ran it as far past the bottom: the slope began in front of the
   steps (14 Nov 2026, his). The steps draw no end line under it (cover1), or their corners stood over it. */
const STEP_LIP = STEP_R;
const stepEdgeZ = (t, hi, lo, reach) => { const rate = STEP_R / STEP_D; return t < reach ? Math.min(hi, hi + STEP_LIP - t * rate) : Math.max(lo, lo + STEP_LIP - (t - reach) * rate); };
/* Steps climbing towards you: the higher floor is nearer than the lower one, so each step's front faces away and only the tops show,
   nearly on top of each other. Drawn from the far step forward; the near side shows the stepped end. */
/* The stepped end of steps climbing towards you, where it shows: the side of the steps in the wood's vertical grain with the dark line at its
   foot, as the end of steps climbing away is, not one flat tone, which read as a grainless wedge on the floor (14 Nov scan, renderer 2). Its
   top edge is left to the treads' own strips, which go over it: a lit row there showed as a dotted line along long flights (G x114).
   zz: how far above its foot; d: how far along the way the steps climb */
const frontEndTone = (pq, gap, zz, d, KK) => zz < 1 ? KK : (Math.floor(d * 16) >> 1) % 3 ? pq(.55) : pq(.4);
/* ...and only where the floor beyond that end is lower than the point: up against a higher floor (the Ground's y34 run ends at a raised square)
   the end is inside it, and drawing it laid a wedge and a sawtooth of rug over that floor. beyond: that floor's height, or null where there's none */
const endHidden = (beyond, zB, zz) => beyond !== null && beyond !== undefined && beyond > zB && beyond >= zB + zz;
/* ...and where a higher floor stands beside the run's first end (c0), its drop wall there: the treads' strips aren't laid over it (16 Nov 2026, his:
   "Yes, fix them", the sawtooth strips at the G y34 62-68 and x60 36-42 ends). Followed back from a strip pixel's point (cc, dd, z above the
   run's foot) along the line of sight to that end's plane: if it meets the wall there, below the higher floor, the wall keeps the pixel.
   side(d): the height of the floor beyond that end at d along the run, or null where there's no higher floor */
/* Retired 29 Nov 2026 (his picture: Ground 70,48, the drop wall on x 70 drawn over the flight's lower treads): that end's wall stands behind the
   flight, never in front (the line of sight towards you leaves the end's plane), so it covered treads that show. The flight runs up to the wall,
   its end the steps' own staircase outline. */
const sideWallCovers = () => false;
/* ...and the run's last end (c1), the one nearer you (16 Nov 2026, his: "small steps ... are overlapping floor tiles that should be drawn over the
   small steps", Floor 3 128,-45): a higher floor beyond that end stands in front of the treads, so a strip pixel whose line of sight towards
   you passes under that floor's top where it starts (c1) is behind it and isn't laid. side1(d): that floor's height at d along the run, or null */
const nearSideCovers = (side1, c1, zB, cc, dd, z) => { if (!side1) return false; const t = c1 - cc; if (t < 0) return false; const hz = side1(dd + t); return hz !== null && hz !== undefined && zB + z + 16 * t < hz; };
/* A flight drawn a tile at a time (o.cell) looks only at that tile on screen: the tile from the floor up to the flight's top (zTop), within the
   whole flight's bounds b = [X0, X1, Y0, Y1]. Everything a slice keeps lies over its tile, so it's the same pixels, without each slice going
   over the whole flight (28 Nov 2026, his: the editor was very slow to redraw) */
function cellClip(w, o, alongY, scr, zTop, b) {
    if (!o.cell) return b;
    const c = alongY ? o.cell.X : o.cell.Y, d = alongY ? o.cell.Y : o.cell.X, q = [];
    for (const cc of [c, c + 1]) for (const dd of [d, d + 1]) for (const z of [0, zTop]) q.push(scr(cc, dd, z));
    return [Math.max(b[0], Math.min(...q.map(p => p[0])) - 2), Math.min(b[1], Math.max(...q.map(p => p[0])) + 2), Math.max(b[2], Math.min(...q.map(p => p[1])) - 2), Math.min(b[3], Math.max(...q.map(p => p[1])) + 2)];
}
function flightUpToYou(w, o) {
    const { axis, c0, c1, dStart, steps, zB, carpet, way } = o, alongY = axis === "y", pq = stepTones(way), grainAt = GHP ? ghGrain : (wayOf(way) || {}).planks ? plankXY : parquetAt;
    const scr = (c, d, z) => alongY ? [Math.round((c - d) * 16) + w.ox, Math.round((c + d) * 8) + w.oy - zB - z] : [Math.round((d - c) * 16) + w.ox, Math.round((c + d) * 8) + w.oy - zB - z];
    const [ca, cb] = carpet || [1e9, 1e9], put = (q, c) => w.b.set(q[0], q[1], c), toned = new Map();
    const rugAt = (cc, path) => { const r = Math.min(Math.floor((cc - ca) * 16), Math.floor((cb - cc) * 16 - 1e-6)), base = r < RUG.ramp.length ? RUG.ramp[r] : RUG.at(68 + (path % 32), RUG.core + (((Math.floor(cc * 16) % 16) + 16) % 16)), key = (base[0] << 16) | (base[1] << 8) | base[2]; if (!toned.has(key)) toned.set(key, stepCarpet(base, way).map(v => Math.round(v))); return toned.get(key); };
    /* Going away from you, each step moves exactly 6 columns along and 1 row, so the steps can be laid as exact pixel strips along the same 2:1 line the floor's edges use.
       Sampling them pixel by pixel lost the lines between steps and made the edges jagged. Each step shows 2 rows past the nearer one: a shaded row along its far edge, then a lit one, then the floor's own grain where more of it shows,
       which is what makes it read as steps. The top one, next to the higher floor, shows all 6. Black only along the far edge of the lowest. */
    const wide = Math.round((c1 - c0) * 16), dim = (c, k) => [c[0] * k | 0, c[1] * k | 0, c[2] * k | 0];
    /* o.cell: only the part over that one floor tile, for drawing the flight a tile at a time (see where it's queued) */
    const inCell = (c, d) => !o.cell || (alongY ? Math.floor(c) === o.cell.X && Math.floor(d) === o.cell.Y : Math.floor(d) === o.cell.X && Math.floor(c) === o.cell.Y);
    /* the end you can see first, so the steps lie over its top */
    const pts = [[c1, dStart, 0], [c1, dStart + steps * STEP_D, steps * STEP_R], [c1, dStart + steps * STEP_D, 0]].map(q => scr(q[0], q[1], q[2]));
    const [X0, X1, Y0, Y1] = cellClip(w, o, alongY, scr, steps * STEP_R, [Math.max(0, Math.min(...pts.map(q => q[0])) - 2), Math.min(w.b.w - 1, Math.max(...pts.map(q => q[0])) + 2), Math.max(0, Math.min(...pts.map(q => q[1])) - 2), Math.min(w.b.h - 1, Math.max(...pts.map(q => q[1])) + 2)]);
    for (let sy = Y0; sy <= Y1; sy++) for (let sx = X0; sx <= X1; sx++) {
        const A = (sx + .5 - w.ox) / 16, B = (sy + .5 - w.oy + zB) / 8, x0 = (A + B) / 2, y0 = (B - A) / 2, c = alongY ? x0 : y0, d = alongY ? y0 : x0, tz = c1 - c, zz = tz * 16, dd = d + tz, k = Math.floor((dd - dStart) / STEP_D);
        if (o.near !== false && zz >= 0 && k >= 0 && k < steps && zz <= (k + 1) * STEP_R && inCell(c1 - 1e-6, dd) && (!o.vis || o.vis(x0 + tz, y0 + tz, zB + zz)) && !(o.endZ && endHidden(o.endZ(dd), zB, zz)) && !(o.rugUnder && o.rugUnder(x0, y0))) w.b.set(sx, sy, frontEndTone(pq, (k + 1) * STEP_R - zz, zz, dd, GHP ? GH_JOINT : C.k));
    }
    for (let k = 0; k < steps; k++) {
        const d0 = dStart + k * STEP_D, z = (k + 1) * STEP_R, rows = k === steps - 1 ? 6 : 2;
        /* One row down the screen, in one column, is 1/16 further across AND 1/16 further along, so the pattern has to move both ways or it shears. */
        for (let u = -rows - 1; u < wide; u++) {
            const p = scr(c0 + u / 16, d0, z);
            for (let r = 0; r <= rows; r++) {
                if (r === rows && k < steps - 1) break;
                const cc = c0 + (u + r + .5) / 16, dd = d0 + (r + .5) / 16; if (cc < c0 || cc >= c1) continue;
                const uu = Math.floor((cc - c0) * 16), end = uu === 0 || (uu === wide - 1 && !o.cover1), far = r === 0, onRug = cc >= ca && cc < cb, rc = onRug && rugAt(cc, k * 6 + r);
                const col = far && k === 0 && !onRug ? (GHP ? GH_JOINT : C.k) : onRug ? (far ? dim(rc, .6) : rc) : far || end ? pq(.3) : r === 1 ? pq(1) : grainAt(alongY ? cc : dd, alongY ? dd : cc);
                if (sideWallCovers(o.sideZ, c0, zB, cc, dd, z) || nearSideCovers(o.sideZ1, c1, zB, cc, dd, z) || !inCell(cc, dd)) continue;
                if (!o.vis || o.vis(alongY ? cc : dd, alongY ? dd : cc, zB + z)) w.b.set(p[0], p[1] + r, col);
            }
        }
    }
}
/* One pixel of the ordinary wall standing on a line. faceY: the wall runs along y at x = line, as a flight's side does when it climbs along y. high: how far up the wall this pixel is, so the top of the wallpaper's repeat can stand in for the cap. */
function stairWallPx(w, faceY, line, sx, sy, high, zFloor) {
    let im = faceY ? SEAMY : SEAMX; const W = 138, T = w.wallTop, CAP = 26, REPEAT = 18;
    let i, p1;
    if (faceY) { const at = line * 16 + w.ox - sx, ym = Math.floor((at - 1) / 128) * 8; i = W - (at - ym * 16); p1 = Math.round((line + ym) * 8) + w.oy - zFloor; }
    else { const at = sx - w.ox + line * 16, xm = Math.floor(at / 128) * 8; i = at - xm * 16; p1 = Math.round((xm + line) * 8) + w.oy - zFloor; }
    let j = sy - p1 + T; if (high > Z1 - CAP) j += REPEAT * Math.ceil((high - (Z1 - CAP)) / REPEAT);
    /* a tile set to full-height dado: the dado twin's pixel (28 Nov 2026) */
    if (w.dadoSet && w.dadoSet.size) { const at = faceY ? line * 16 + w.ox - sx : sx - w.ox + line * 16, t = faceY ? Math.floor((at - 1) / 16) : Math.floor(at / 16); if (w.dadoSet.has((faceY ? "y|" : "x|") + line + "|" + t)) im = dadoOf(im); }
    if (i < 0 || i >= im.w || j < 0 || j >= im.h) return null;
    const s = (j * im.w + i) * 4; return im.rgba[s + 3] < 128 ? null : [im.rgba[s], im.rgba[s + 1], im.rgba[s + 2]];
}
function flight(w, o) {
    const { axis, c0, c1, dTop, steps, zB, carpet, way } = o, alongY = axis === "y", pq = stepTones(way, !!o.tiled), planks = !!(wayOf(way) || {}).planks, grainAt = GHP && o.tiled ? ghGrain : planks ? plankXY : parquetAt, tiled = !!o.tiled, woody = tiled || planks, R = o.rise || 8, D = o.tread || .5, dBot = dTop + steps * D, topOf = k => (k + 1) * R + (k === steps - 1 ? o.topExtra || 0 : 0), topZ = topOf(steps - 1);
    const scr = (c, d, z) => alongY ? [Math.round((c - d) * 16) + w.ox, Math.round((c + d) * 8) + w.oy - zB - z] : [Math.round((d - c) * 16) + w.ox, Math.round((c + d) * 8) + w.oy - zB - z];
    const pts = [[c0, dBot, 0], [c1, dBot, 0], [c0, dTop, topZ], [c1, dTop, topZ], [c1, dTop, 0], [c0, dTop, 0]].map(q => scr(q[0], q[1], q[2]));
    const [X0, X1, Y0, Y1] = cellClip(w, o, alongY, scr, topZ, [Math.max(0, Math.min(...pts.map(q => q[0])) - 2), Math.min(w.b.w - 1, Math.max(...pts.map(q => q[0])) + 2), Math.max(0, Math.min(...pts.map(q => q[1])) - 2), Math.min(w.b.h - 1, Math.max(...pts.map(q => q[1])) + 2)]);
    const [ca, cb] = carpet || [1e9, 1e9], tones = new Map();
    const tone = (c, k) => { const key = (c[0] << 16 | c[1] << 8 | c[2]) + "|" + k; let v = tones.get(key); if (!v) { const t = stepCarpet(c, way); v = [Math.min(255, t[0] * k) | 0, Math.min(255, t[1] * k) | 0, Math.min(255, t[2] * k) | 0]; tones.set(key, v); } return v; };
    const wide = Math.round((c1 - c0) * 16), KK = GHP && tiled ? GH_JOINT : C.k;      // the gallery's small steps: its own dark line, not black
    const skin = (cc, path, wood, k) => {
        const u = Math.floor((cc - c0) * 16);
        if (u < 1 || (u >= wide - 1 && !o.cover1)) return KK;      // cover1: a moulding climbing the flight is that end's line
        if (cc >= ca && cc < cb) {
            const r = Math.min(Math.floor((cc - ca) * 16), Math.floor((cb - cc) * 16 - 1e-6));
            const base = r < RUG.ramp.length ? RUG.ramp[r] : RUG.at(68 + (path % 32), RUG.core + (((Math.floor(cc * 16) % 16) + 16) % 16));
            return tone(base, k);
        }
        return wood(u);
    };
    for (let sy = Y0; sy <= Y1; sy++) for (let sx = X0; sx <= X1; sx++) {
        const A = (sx + .5 - w.ox) / 16, B = (sy + .5 - w.oy + zB) / 8, x0 = (A + B) / 2, y0 = (B - A) / 2, c = alongY ? x0 : y0, d = alongY ? y0 : x0;
        let best = -1e9, col = null;
        for (let k = 0; k < steps; k++) {
            const front = dBot - k * D, back = front - D;
            /* the tread */
            const tt = topOf(k) / 16;
            if (tt > best) {
                const cc = c + tt, dd = d + tt;
                if (cc >= c0 && cc < c1 && dd < front && dd >= back) {
                    const depth = (front - dd) * 16, deep = D * 16 - 1, shade = depth < 1 ? 1.5 : depth >= deep ? .55 : 1.12;
                    best = tt;
                    col = skin(cc, k * 16 + 8 + Math.floor(depth), woody ? () => depth < 1 ? pq(1) : depth >= deep ? pq(.35) : grainAt(alongY ? cc : dd, alongY ? dd : cc) : u => depth < 1 ? C.d6 : depth >= deep ? C.d1 : (((u >> 2) + k) % 3 ? C.d4 : C.d3), shade);
                }
            }
            /* the riser */
            const tr = front - d, zz = tr * 16;
            if (tr > best && zz >= k * R && zz < topOf(k)) {
                const cc = c + tr;
                if (cc >= c0 && cc < c1) {
                    const h = zz - k * R, tall = topOf(k) - k * R, shade = h >= tall - 1 ? .42 : h < 1 ? .5 : .66;
                    best = tr;
                    col = skin(cc, k * 16 + Math.floor(h), woody ? u => h >= tall - 1 ? pq(0) : h < 1 ? pq(.15) : (u >> 1) % 3 ? pq(.42) : pq(.3) : () => h >= tall - 1 ? C.d0 : h < 1 ? C.d1 : C.d2, shade);
                }
            }
        }
        /* the side facing you */
        const ts = c1 - c, ds = d + ts, zs = ts * 16;
        if (o.near !== false && ts > best && ds >= dTop && ds < dBot && zs >= 0) {
            const k = Math.floor((dBot - ds) / D), top = topOf(k);
            if (zs < top) { const gap = top - zs, wallAt = !tiled && (gap < 1 ? C.k : stairWallPx(w, alongY, c1, sx, sy, zs + zB - (o.wallFloor === undefined ? zB : o.wallFloor), o.wallFloor === undefined ? zB : o.wallFloor)); best = ts; col = wallAt || (woody ? (gap < 1 ? pq(1) : gap < 2 ? pq(0) : zs < 1 ? KK : (Math.floor(ds * 16) >> 1) % 3 ? pq(.55) : pq(.4)) : (gap < 1 ? C.d6 : gap < 2 ? C.k : zs < 1 ? C.k : ((Math.floor(ds * 16) >> 1) % 6 === 0 ? C.d2 : C.d3))); }
        }
        /* o.cell: only the part over that one floor tile (the side facing you belongs to the last tile across) */
        if (col && o.cell) { const pc = Math.min(c1 - 1e-6, Math.max(c0, (alongY ? x0 : y0) + best)), pd = Math.min(dBot - 1e-6, Math.max(dTop, (alongY ? y0 : x0) + best)), CX = Math.floor(alongY ? pc : pd), CY = Math.floor(alongY ? pd : pc); if (CX !== o.cell.X || CY !== o.cell.Y) col = null; }
        if (col && (!o.vis || o.vis(x0 + best, y0 + best, zB + best * 16))) w.b.set(sx, sy, col);
    }
}
/* Small steps that meet (13 Nov 2026, his: "Draw both inner and outer corner pieces for the small steps, and make it so when small steps are placed
   directly next to each other they merge together"): runs joined end to end round a corner make one stepped surface. Each point's distance down
   the flight is the least from any run there (an inner corner, where two runs overlap), or, in the square beyond two runs' ends at an outer corner,
   the greater of the two (so the treads turn the corner as an L). Cast per pixel the way flight() is, in flight()'s colours for steps that climb
   away from you and flightUpToYou()'s for steps that climb towards you; each run keeps its own colours up to the corner's diagonal.
   runs: { alongY, line, c0, c1, back, j0, j1 (an end that joins another run: no end line), x0, x1 (an end that turns an outer corner), carpet }
   corners: { X, Y, sx, sy, rx (the run whose steps climb along x), ry }. only(X, Y): this sprite's share of the group. */
function stepGroup(w, o) {
    const { runs, corners, steps, zB, way } = o, R = STEP_R, D = STEP_D, reach = steps * D, top = steps * R, EPS = 1e-7;
    const pq = stepTones(way), grainAt = GHP ? ghGrain : (wayOf(way) || {}).planks ? plankXY : parquetAt, KK = GHP ? GH_JOINT : C.k;
    const cOf = (r, X, Y) => r.alongY ? X : Y, dOf = (r, X, Y) => r.alongY ? Y : X, sOf = (r, X, Y) => r.back ? dOf(r, X, Y) - r.line : r.line - dOf(r, X, Y);
    /* how far down the flight a point is, and whose colours it takes */
    const at = (X, Y) => {
        let s = Infinity, gov = null;
        for (const r of runs) { const c = cOf(r, X, Y); if (c < r.c0 || c >= r.c1) continue; const v = sOf(r, X, Y); if (v < -1 || v > reach) continue; if (v < s) { s = v; gov = r; } }
        for (const k of corners) { const dx = (X - k.X) * k.sx, dy = (Y - k.Y) * k.sy; if (dx < 0 || dy < 0 || dx > reach || dy > reach) continue; const v = Math.max(dx, dy); if (v < s) { s = v; gov = dx >= dy ? k.rx : k.ry; } }
        return gov ? { s, gov } : null;
    };
    const tones = new Map(), tone = (c, k) => { const key = (c[0] << 16 | c[1] << 8 | c[2]) + "|" + k; let v = tones.get(key); if (!v) { const t = stepCarpet(c, way); v = [Math.min(255, t[0] * k) | 0, Math.min(255, t[1] * k) | 0, Math.min(255, t[2] * k) | 0]; tones.set(key, v); } return v; };
    const rugBase = (r, cc, path) => { const [ca, cb] = r.carpet, q = Math.min(Math.floor((cc - ca) * 16), Math.floor((cb - cc) * 16 - 1e-6)); return q < RUG.ramp.length ? RUG.ramp[q] : RUG.at(68 + (path % 32), RUG.core + (((Math.floor(cc * 16) % 16) + 16) % 16)); };
    const onRug = (r, cc) => r.carpet && cc >= r.carpet[0] && cc < r.carpet[1] && cc >= r.c0 && cc < r.c1;
    const toned = new Map(), rugTone = base => { const key = (base[0] << 16) | (base[1] << 8) | base[2]; if (!toned.has(key)) toned.set(key, stepCarpet(base, way).map(v => Math.round(v))); return toned.get(key); };
    const dim = (c, k) => [c[0] * k | 0, c[1] * k | 0, c[2] * k | 0];
    const colour = h => {
        const r = h.r, cc = cOf(r, h.X, h.Y), u = Math.floor((cc - r.c0) * 16), wide = Math.round((r.c1 - r.c0) * 16), end0 = !r.j0 && u < 1, end1 = !r.j1 && !r.cover1 && u >= wide - 1;
        if (h.kind === "near") { if (!r.back) return frontEndTone(pq, h.top - h.z, h.z, dOf(r, h.X, h.Y), KK); const gap = h.top - h.z; return gap < 1 ? pq(1) : gap < 2 ? pq(0) : h.z < 1 ? KK : (Math.floor(dOf(r, h.X, h.Y) * 16) >> 1) % 3 ? pq(.55) : pq(.4); }
        if (h.kind === "riser") {
            if (end0 || end1) return KK;
            const shade = h.h >= R - 1 ? .42 : h.h < 1 ? .5 : .66;
            if (onRug(r, cc)) return tone(rugBase(r, cc, h.k * 16 + Math.floor(h.h)), shade);
            return h.h >= R - 1 ? pq(0) : h.h < 1 ? pq(.15) : (u >> 1) % 3 ? pq(.42) : pq(.3);
        }
        if (h.kind === "tread") {
            const depth = ((steps - h.k) * D - h.s) * 16;
            if (end0 || end1) return KK;
            const deep = D * 16 - 1, shade = depth < 1 ? 1.5 : depth >= deep ? .55 : 1.12;
            if (onRug(r, cc)) return tone(rugBase(r, cc, h.k * 16 + 8 + Math.floor(depth)), shade);
            return depth < 1 ? pq(1) : depth >= deep ? pq(.35) : grainAt(h.X, h.Y);
        }
        const row = h.row, far = row === 0, rug = onRug(r, cc), rc = rug && rugTone(rugBase(r, cc, h.k * 6 + row));
        const end = (!r.j0 && u === 0) || (!r.j1 && !r.cover1 && u === wide - 1);
        return far && h.k === 0 && !rug ? KK : rug ? (far ? dim(rc, .6) : rc) : far || end ? pq(.3) : row === 1 ? pq(1) : grainAt(h.X, h.Y);
    };
    const scr = (X, Y, z) => [Math.round((X - Y) * 16) + w.ox, Math.round((X + Y) * 8) + w.oy - zB - z], B0 = o.box;
    const pts = []; for (const X of [B0.x0, B0.x1]) for (const Y of [B0.y0, B0.y1]) for (const z of [0, top]) pts.push(scr(X, Y, z));
    /* the stepped end of steps climbing towards you is filled within the same bounds flightUpToYou() fills it in */
    const endBox = r => { if (!r.endBox) { const P = (d, z) => r.alongY ? scr(r.c1, d, z) : scr(d, r.c1, z), q = [P(r.line - reach, 0), P(r.line, top), P(r.line, 0)]; r.endBox = [Math.min(...q.map(v => v[0])) - 2, Math.max(...q.map(v => v[0])) + 2, Math.min(...q.map(v => v[1])) - 2, Math.max(...q.map(v => v[1])) + 2]; } return r.endBox; };
    const SX0 = Math.max(0, Math.min(...pts.map(q => q[0])) - 2), SX1 = Math.min(w.b.w - 1, Math.max(...pts.map(q => q[0])) + 2), SY0 = Math.max(0, Math.min(...pts.map(q => q[1])) - 2), SY1 = Math.min(w.b.h - 1, Math.max(...pts.map(q => q[1])) + 2);
    for (let sy = SY0; sy <= SY1; sy++) for (let sx = SX0; sx <= SX1; sx++) {
        const A = (sx + .5 - w.ox) / 16, B = (sy + .5 - w.oy + zB) / 8, x0 = (A + B) / 2, y0 = (B - A) / 2;
        let best = -1e9, hit = null;
        for (let k = 0; k < steps; k++) {
            /* the tread */
            const tt = (k + 1) * R / 16;
            if (tt > best) { const X = x0 + tt, Y = y0 + tt, q = at(X, Y); if (q && q.gov.back && q.s >= 0 && Math.floor(q.s / D) === steps - 1 - k) { best = tt; hit = { kind: "tread", k, X, Y, s: q.s, r: q.gov }; } }
            /* the risers facing you, round any outer corner too */
            const e = (steps - k) * D;
            for (const r of runs) {
                if (!r.back) continue;
                const t = r.line + e - (r.alongY ? y0 : x0), zz = t * 16; if (t <= best || zz < k * R || zz >= (k + 1) * R) continue;
                const X = x0 + t, Y = y0 + t, cc = cOf(r, X, Y); if (cc < r.c0 - (r.x0 ? e : 0) || cc >= r.c1 + (r.x1 ? e : 0)) continue;
                const q = at(X, Y); if (q && q.s < e - EPS) continue;      // inside a step of another run: an inner corner
                best = t; hit = { kind: "riser", k, h: zz - k * R, X, Y, r };
            }
        }
        /* the end facing you, where a run doesn't join another */
        for (const r of runs) {
            if (r.j1 || r.noNear) continue;
            const t = r.c1 - (r.alongY ? x0 : y0); if (t <= best || t < 0) continue;
            const X = x0 + t, Y = y0 + t, s = sOf(r, X, Y), zs = t * 16;
            if (r.back) { if (s < 0 || s >= reach) continue; const ts = (steps - Math.floor(s / D)) * R; if (zs >= ts) continue; best = t; hit = { kind: "near", X, Y, z: zs, top: ts, r }; }
            else { const kk = Math.floor((reach - s) / D), bx = endBox(r); if (kk < 0 || kk >= steps || zs > (kk + 1) * R || sx < bx[0] || sx > bx[1] || sy < bx[2] || sy > bx[3] || (r.endZ && endHidden(r.endZ(dOf(r, X, Y)), zB, zs)) || (r.rugUnder && r.rugUnder(x0, y0))) continue; best = t; hit = { kind: "near", X, Y, z: zs, top: (kk + 1) * R, r }; }
        }
        /* Steps climbing towards you show only a strip of each tread, laid exactly as flightUpToYou() lays them (two rows a step, more on the top
           one), so a run that meets another matches one that doesn't, row for row. The strips go over that end. */
        for (let k = 0; k < steps; k++) {
            const tt = (k + 1) * R / 16, rows = k === steps - 1 ? 6 : 1;
            for (const r of runs) {
                if (r.back || (tt <= best && !(hit && hit.kind === "near" && !hit.r.back))) continue;
                const d0 = r.line - reach + k * D, m = r.alongY ? sx - w.ox : w.ox - sx, row = sy - w.oy + zB + (k + 1) * R - Math.round((32 * d0 + m) / 2);
                if (row < 0 || row > rows) continue;
                const cc = d0 + (m + row + .5) / 16, dd = d0 + (row + .5) / 16, X = r.alongY ? cc : dd, Y = r.alongY ? dd : cc, q = at(X, Y);
                if (!q || q.gov !== r || !(q.s < 0 ? k === steps - 1 : Math.floor(q.s / D) === steps - 1 - k)) continue;
                if (sideWallCovers(r.sideZ, r.c0, zB, cc, dd, (k + 1) * R) || nearSideCovers(r.sideZ1, r.c1, zB, cc, dd, (k + 1) * R)) continue;
                best = tt; hit = { kind: "strip", k, row, X, Y, r };
            }
        }
        if (!hit || !o.only(hit.X, hit.Y)) continue;
        if (o.vis && !o.vis(hit.X, hit.Y, zB + best * 16)) continue;
        w.b.set(sx, sy, colour(hit));
    }
}
/* A flight's banisters, one each side: a proper moulded rail of five rows on a spindle per step, with a post at each end.
   They're drawn after the walls round them, or those paint over most of them, and put(x, y, colour, c, d, z) says which pixels of them can be seen from here, at what height in the room. */
/* With floor beyond its open side at its foot, that side's up against a wall that stands in front of it, so it has no rail to see */
const railsFor = (f, patches) => { const dBot = f.dTop + f.steps * .5 - .5, X = f.axis === "y" ? f.c1 : dBot, Y = f.axis === "y" ? dBot : f.c1, inFloor = (A, B) => patches.some(q => !q.notch && A >= q.x0 && A < q.x1 && B >= q.y0 && B < q.y1), walled = !inFloor(X, Y) && (f.axis === "y" ? inFloor(X, Y + 1) : inFloor(X + 1, Y)); return walled ? { ...f, near: false } : f; };
function flightRails(w, o, paint) {
    const { axis, c0, c1, steps, zB } = o, alongY = axis === "y", D = .5, dTop = o.dTop, dBot = dTop + steps * D;
    const put = (x, y, col, c, d, z) => paint(x, y, col, alongY ? c : d, alongY ? d : c, z);
    const at = (c, d, z) => alongY ? [Math.round((c - d) * 16) + w.ox, Math.round((c + d) * 8) + w.oy - zB - z] : [Math.round((d - c) * 16) + w.ox, Math.round((c + d) * 8) + w.oy - zB - z];
    const RAIL = 22, len = steps * 8, PROFILE = [C.k, C.d7, C.d6, C.d5, C.d3, C.k];
    const dot = (c, d, z, up, col) => { const q = at(c, d, z); put(q[0], q[1] - up, col, c, d, zB + z + up); };
    const rail = (c, near) => {
        for (let i = 8; i < len; i += 8) { const d = dBot - i / 16, z = i - 8 + 8; /* a spindle on each step */ for (let h = 1; h < RAIL - 2; h++) { const q = at(c, d, z + h); put(q[0], q[1], C.k, c, d, zB + z + h); put(q[0] + 1, q[1], h % 6 === 3 ? C.d6 : C.d5, c, d, zB + z + h); put(q[0] + 2, q[1], C.k, c, d, zB + z + h); } }
        const rowOf = i => at(c, dBot - i / 16, i + RAIL)[1];
        for (let i = 0; i <= len; i++) {
            const d = dBot - i / 16, z = i + RAIL; PROFILE.forEach((col, r) => dot(c, d, z, 3 - r, col));
            /* where the next column jumps two rows, carry the outline across the gap */
            const q = at(c, d, z), rise = i < len ? q[1] - rowOf(i + 1) : 0, sag = i > 0 ? rowOf(i - 1) - q[1] : 0;
            for (let g = 1; g < rise; g++) put(q[0], q[1] - 3 - g, C.k, c, d, zB + z + 3 + g);
            for (let g = 1; g < sag; g++) put(q[0], q[1] + 2 + g, C.k, c, d, zB + z - 2 - g);
        }
        /* the post at each end */
        const post = (d, z, tall) => { for (let h = 0; h < tall; h++) for (let k = -2; k <= 2; k++) { const q = at(c, d, z + h); put(q[0] + k, q[1], Math.abs(k) === 2 ? C.k : k < 0 ? C.d6 : k === 0 ? C.d4 : C.d2, c, d, zB + z + h); } for (let k = -2; k <= 2; k++) for (let h = 0; h < 3; h++) { const q = at(c, d, z + tall + h); put(q[0] + k, q[1], h === 2 || Math.abs(k) === 2 ? C.k : k < 1 ? C.b4 : C.b2, c, d, zB + z + tall + h); } };
        post(dBot, 0, RAIL + 3);
        post(dTop, len, RAIL + 3);
        /* flat along the landing's back wall, on spindles like the rest */
        if (!near && o.run) { const n = o.run * 16; for (let j = 1; j <= n; j++) { const d = dBot + j / 16, z = RAIL; PROFILE.forEach((col, r) => dot(c, d, z, 3 - r, col)); if (j % 8 === 0 && j < n) for (let h = 1; h < RAIL - 2; h++) { const q = at(c, d, h); put(q[0], q[1], C.k, c, d, zB + h); put(q[0] + 1, q[1], h % 6 === 3 ? C.d6 : C.d5, c, d, zB + h); put(q[0] + 2, q[1], C.k, c, d, zB + h); } } post(dBot + o.run, 0, RAIL + 3); }
        if (near && o.landRun) { const n = o.landRun * 16; for (let j = 1; j <= n; j++) { const d = dTop - j / 16, z = len + RAIL; PROFILE.forEach((col, r) => dot(c, d, z, 3 - r, col)); if (j % 8 === 0 && j < n) for (let h = 1; h < RAIL - 2; h++) { const q = at(c, d, len + h); put(q[0], q[1], C.k, c, d, zB + len + h); put(q[0] + 1, q[1], h % 6 === 3 ? C.d6 : C.d5, c, d, zB + len + h); put(q[0] + 2, q[1], C.k, c, d, zB + len + h); } } post(dTop - o.landRun, len, RAIL + 3); }
    };
    if (o.far !== false) rail(c0 + .3, false);
    if (o.near !== false) rail(c1 - .3, true);
    /* The Christmas garland wound round the banister (9 Nov 2026, his pick of the mock-ups: "D2", turns well apart with the rail showing
       between them). A thick rope of greenery coiled round the rail: where it passes in front, it crosses the rail on the slant; behind, it
       only shows where it comes out above or below the rail, darker. Holly on every other turn, a bulb on each, berries between. Drawn into a
       picture of its own first, so it gets a clean outline, then through put like the rail, so whatever stands in front still covers it. */
    const GAR = { hi: [108, 176, 94], m1: [79, 168, 88], m2: [63, 138, 68], lo: [47, 125, 58], dk: [28, 84, 38], k: [10, 8, 8] };
    const BULB = [[255, 90, 74], [255, 210, 74], [90, 208, 106], [90, 160, 255], [255, 138, 216]];
    const coil = (c) => {
        const PITCH = 10, RC = 3.9, TUBE = 1.45, RAILH = 2.6, px = new Map();
        const axisAt = i => { const q = at(c, dBot - i / 16, i + RAIL); return [q[0], q[1] + .5]; };
        const d0 = axisAt(0), d1 = axisAt(1), dx = d1[0] - d0[0], dy = d1[1] - d0[1], L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L;      // across the rail on screen
        const sgn = ny < 0 ? -1 : 1, Nx = nx * sgn, Ny = ny * sgn;                                                                       // pointing down the screen
        const mark = (x, y, v) => { const k = x + "," + y, was = px.get(k); if (!was || v.front > was.front || (v.front === was.front && v.rank > was.rank)) px.set(k, v); };
        for (let i = 0; i <= len; i += .08) {
            const th = 2 * Math.PI * i / PITCH, cs = Math.cos(th), sn = Math.sin(th), a = axisAt(i), front = cs > 0 ? 1 : 0;
            const cx = a[0] - Nx * RC * sn, cy = a[1] - Ny * RC * sn, dd = dBot - i / 16;
            for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) {
                const X = Math.round(cx + u), Y = Math.round(cy + v), ex = X - cx, ey = Y - cy, r = Math.hypot(ex, ey), WX = X - w.ox, WY = Y - w.oy, rag = ((((WX * 2654435761) ^ (WY * 40503)) >>> 0) % 100) / 100; if (r > TUBE + .25 + (rag > .7 ? .7 : 0)) continue;
                /* behind the rail, only where it comes out past its edges */
                if (!front) { const across = (X - a[0]) * Nx + (Y - a[1]) * Ny; if (Math.abs(across) < RAILH) continue; }
                /* lit from above and the left; the side away from you darker; a little needle texture */
                const lit = -(ex * Nx + ey * Ny) / TUBE * .55 - ex / TUBE * .25 + (front ? cs * .45 : -.6), n = (((X - w.ox) * 73856093) ^ ((Y - w.oy) * 19349663)) & 7;
                const col = !front ? (n < 2 ? GAR.lo : GAR.dk) : lit > .6 ? (n < 2 ? GAR.hi : n < 5 ? GAR.m1 : GAR.m2) : lit > .2 ? (n < 2 ? GAR.m1 : n < 5 ? GAR.m2 : GAR.lo) : lit > -.15 ? (n < 3 ? GAR.m2 : GAR.lo) : (n < 3 ? GAR.lo : GAR.dk);
                mark(X, Y, { col, front, rank: lit, c, d: dd, z: zB + i + RAIL + (Y < a[1] ? 2 : 0) });
            }
        }
        /* the outline: a dark pixel round the rope wherever it meets something else, so each turn reads clearly against the rail and wall */
        const out = new Map();
        for (const [k, v] of px) { const [X, Y] = k.split(",").map(Number); for (const [p, q] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k2 = (X + p) + "," + (Y + q); if (px.has(k2) || out.has(k2)) continue; if (!v.front) { const a = axisAt(Math.max(0, Math.min(len, (v.z - zB - RAIL)))); const across = (X + p - a[0]) * Nx + (Y + q - a[1]) * Ny; if (Math.abs(across) < RAILH) continue; } out.set(k2, { ...v, col: GAR.k }); } }
        for (const [k, v] of out) { const [X, Y] = k.split(",").map(Number); put(X, Y, v.col, v.c, v.d, v.z); }
        for (const [k, v] of px) { const [X, Y] = k.split(",").map(Number); put(X, Y, v.col, v.c, v.d, v.z); }
        /* on each turn where it crosses in front: holly on every other one, a bulb on each, berries between */
        for (let t = 0, n = 0; (t + .5) * PITCH <= len; t++) {
            const i = t * PITCH + PITCH * .25, a = axisAt(i), dd = dBot - i / 16, zz = zB + i + RAIL + 3;
            const top = [Math.round(a[0] - Nx * 2), Math.round(a[1] - Ny * 2)], bot = [Math.round(a[0] + Nx * 3), Math.round(a[1] + Ny * 3)];
            if (t % 2 === 0) { const s2 = (n++ & 1) ? -1 : 1;
                for (const [p, q, col] of [[-2, 0, GAR.k], [-1, -1, GAR.k], [0, -1, GAR.k], [1, -1, GAR.k], [2, 0, GAR.k], [-1, 0, GAR.hi], [0, 0, GAR.m1], [1, 0, GAR.hi], [-3, 1, GAR.k], [3, 1, GAR.k], [-2, 1, GAR.m2], [2, 1, GAR.m2]]) put(top[0] + p * s2, top[1] + q, col, c, dd, zz);
                for (const [p, q, col] of [[0, -2, [224, 53, 42]], [-1, -2, [255, 138, 120]], [1, -2, [168, 31, 22]], [0, -3, [224, 53, 42]]]) put(top[0] + p, top[1] + q, col, c, dd, zz + 1); }
            else { put(top[0], top[1] - 1, [224, 53, 42], c, dd, zz); put(top[0] - 1, top[1] - 1, [255, 138, 120], c, dd, zz); }
            const B = BULB[t % BULB.length]; put(bot[0], bot[1] - 1, [20, 30, 20], c, dd, zz); put(bot[0], bot[1], [255, 246, 220], c, dd, zz); put(bot[0] - 1, bot[1], B, c, dd, zz); put(bot[0] + 1, bot[1], B, c, dd, zz); put(bot[0], bot[1] + 1, B, c, dd, zz);
        }
    };
    if (o.garland) { if (o.far !== false) coil(c0 + .3); if (o.near !== false) coil(c1 - .3); }
}
function flightY(w, a, b, yTop, steps, zB) {
    /* climbs toward -y; step 0 is the top. Half a tile deep, 8px rise. */
    const wpx = (b - a) * 16;
    for (let i = 0; i < steps; i++) {
        const y = yTop + i * .5, z = zB + (steps - i) * 8;
        const o = [Math.round((a - y) * 16) + w.ox, Math.round((a + y) * 8) + w.oy - z];
        for (let v = 0; v < 8; v++) for (let u = 0; u < wpx; u++) {
            const sx = o[0] + u - v, sy = o[1] + Math.floor(u / 2) + Math.floor(v / 2);
            let c = treadCol(u, v, wpx);
            if (v >= 7) c = u < 16 || u >= wpx - 16 ? C.d6 : C.b4;
            w.b.set(sx, sy, c); w.b.set(sx - 1, sy, c);
        }
        for (let u = 0; u <= wpx; u++) for (let h = 1; h <= 8; h++) {
            const sx = o[0] + u - 8, sy = o[1] + Math.floor(u / 2) + 4 + h;
            let c = (u >= 16 && u < wpx - 16) ? ((u % 2) ? hex("3a0000") : TR.run[0]) : C.d2;
            if (h === 8) c = C.k; else if (h === 1) c = C.d1;
            w.b.set(sx, sy, c);
        }
    }
    /* the side you can see */
    const yBot = yTop + steps * .5, base = [Math.round((b - yBot) * 16) + w.ox, Math.round((b + yBot) * 8) + w.oy - zB];
    for (let v = 0; v <= steps * 8; v++) {
        const top = (Math.floor(v / 8) + 1) * 8 - 2;
        for (let h = -1; h <= top; h++) {
            const sx = base[0] + v, sy = base[1] - Math.floor(v / 2) - h;
            let c = (v >> 1) % 6 === 0 ? C.d2 : C.d3;
            if (h === top) c = C.d6; else if (h === top - 1) c = C.k; else if (h <= 0) c = C.k;
            w.b.set(sx, sy, c);
        }
    }
    /* handrails with a post on every other step */
    for (const side of [a, b]) {
        const s0 = [Math.round((side - yBot) * 16) + w.ox, Math.round((side + yBot) * 8) + w.oy - zB];
        for (let v = 0; v <= steps * 8; v++) {
            const sx = s0[0] + v, sy = s0[1] - Math.floor(v / 2) - v - 15;
            w.b.set(sx, sy - 1, C.k); w.b.set(sx, sy, C.b4); w.b.set(sx, sy + 1, C.b2); w.b.set(sx, sy + 2, C.k);
            if (v % 16 === 4) for (let h = 3; h < 15; h++) w.b.set(sx, sy + h, C.b1);
        }
        for (let h = 0; h < 20; h++) { w.b.set(s0[0] - 1, s0[1] - h, C.k); w.b.set(s0[0], s0[1] - h, C.d6); w.b.set(s0[0] + 1, s0[1] - h, C.d3); w.b.set(s0[0] + 2, s0[1] - h, C.k); }
        for (let a2 = -1; a2 <= 2; a2++) for (let j = 20; j < 23; j++) w.b.set(s0[0] + a2, s0[1] - j, C.b4);
    }
}
function flightX(w, y0, y1, xTop, steps, zB, o) {
    /* climbs toward -x; step 0 is the top */
    o = o || {};
    const wpx = (y1 - y0) * 16;
    for (let i = 0; i < steps; i++) {
        const x = xTop + i * .5, z = zB + (steps - i) * 8;
        const a = [Math.round((x - y1) * 16) + w.ox, Math.round((x + y1) * 8) + w.oy - z];
        for (let v = 0; v < 8; v++) for (let u = 0; u < wpx; u++) {
            const sx = a[0] + u + v, sy = a[1] - Math.floor(u / 2) + Math.floor(v / 2);
            let c = treadCol(u, v, wpx);
            if (o.band) { const yy = y1 - u / 16, rel = Math.min(yy - o.band[0], o.band[1] - yy); c = rel < 0 ? ((sx >> 1) % 3 ? hex("b2814b") : hex("9e7247")) : rel < 1 ? ((u % 2) ? TR.trim[0] : TR.trim[1]) : ((u % 2) ? TR.run[0] : TR.run[1]); }
            if (v >= 7) c = (o.band ? (y1 - u / 16 < o.band[0] || y1 - u / 16 >= o.band[1]) : (u < 3 || u >= wpx - 3)) ? C.d6 : C.b4;
            w.b.set(sx, sy, c); w.b.set(sx + 1, sy, c);
        }
        for (let u = 0; u <= wpx; u++) for (let h = 1; h <= 8; h++) {
            const sx = a[0] + u + 8, sy = a[1] - Math.floor(u / 2) + 4 + h;
            const yy = y1 - u / 16, inR = (u >= 16 && u < wpx - 16);
            let c = inR ? ((u % 2) ? hex("510000") : hex("3a0000")) : C.d3;
            if (h === 8) c = C.k; else if (h === 1) c = C.d0;
            w.b.set(sx, sy, c);
        }
    }
    if (o.side !== false) {
        /* the side facing you, along the near edge of the flight */
        const xBot = xTop + steps * .5, base = [Math.round((xBot - y1) * 16) + w.ox, Math.round((xBot + y1) * 8) + w.oy - zB];
        for (let v = 0; v <= steps * 8; v++) {
            const top = (Math.floor(v / 8) + 1) * 8 - 2;
            for (let h = -1; h <= top; h++) {
                const sx = base[0] - v, sy = base[1] - Math.floor(v / 2) - h;
                let c = (v >> 1) % 6 === 0 ? C.d3 : C.d4;
                if (h === top) c = C.d7; else if (h === top - 1) c = C.k; else if (h <= 0) c = C.k;
                w.b.set(sx, sy, c);
            }
        }
    }
}

/* ---- a standing lamp: new art, and a real light source ---- */
/* Floor lamps: the art is in floor-lamps.js. A lamp keeps its own colours on every floor, its glowing parts stay out of
   the room's lighting so a lit shade never bleaches, and it leaves a soft shadow at its foot. */
const LAMP_STYLES = FloorLamps.STYLES;
function floorLamp(w, tx, ty, style, colour, lift) {
    const kind = style === "tableglobe" || LAMP_STYLES[style] ? style : "hotel", p = w.S(tx + .5, ty + .5), up = lift || 0;
    w.sprites.push({ depth: tx + ty + (up ? .55 : .4), draw: () => {
        const bd = w.b, cx = p[0], cy = p[1] - up, art = FloorLamps.pixels(kind, !!w.lightsOff, colour);
        if (w.footShadows && !up) w.footShadows.push([cx, cy, w.z]);
        for (const [dx, dy, c, g] of art.list) {
            const X = cx + dx, Y = cy + dy;
            bd.set(X, Y, c);
            if (X < 0 || Y < 0 || X >= bd.w || Y >= bd.h) continue;
            const i = Y * bd.w + X, v = ((c[0] << 16) | (c[1] << 8) | c[2]) + 1;
            if (w.keep) w.keep[i] = v;
            if (w.glowing) w.glowing[i] = g ? v : 0;
        }
    }});
    w.lamps.push({ free: true, tx: tx + .5, ty: ty + .5, lz: w.z + up, x: p[0], y: p[1] - up - FloorLamps.pixels(kind, false).lightH, colour });
}

/* ---- the entrance ----
   The client's own: an alcove piece the size of an 8-tile stretch of wall, and the arch that stands in front of whoever walks through it, with its
   EXIT sign. Both are stretched to these taller walls below the sign, so the arch is taller and the sign stays by the cap. */
function framed(alcove, arch, dx, dy, flip) {
    const o = { w: alcove.w, h: alcove.h, rgba: Buffer.alloc(alcove.w * alcove.h * 4) };
    for (let j = 0; j < arch.h; j++) for (let i = 0; i < arch.w; i++) { const q = (j * arch.w + i) * 4; if (arch.rgba[q + 3] < 128) continue; const X = flip ? alcove.w - 1 - (dx + i) : dx + i, Y = dy + j; if (X < 0 || Y < 0 || X >= o.w || Y >= o.h) continue; arch.rgba.copy(o.rgba, (Y * o.w + X) * 4, q, q + 4); }
    return o;
}
const portalMemo = new Map();
/* phase: how many tiles along the wall's 8-tile repeat the entrance stands, so the wallpaper beside the arch still runs true */
const portalArt = (phase = 0) => portalMemo.get(STYLE + phase) || (portalMemo.set(STYLE + phase, (() => {
    const REG_HALL = require("../art/regs.json").hall, reg = n => REG_HALL[n] || [0, 0], eY = piece("entry_upper_right"), eX = piece("entry_upper_left"), m = piece("entry_upper_right_mask"), m2 = piece("entry_upper_left_mask"), rE = reg("entry_upper_right"), rM = reg("entry_upper_right_mask"), rE2 = reg("entry_upper_left"), rM2 = reg("entry_upper_left_mask");
    const mY = framed(eY, m, rE[0] - rM[0], rE[1] - rM[1], false), mX = framed(eX, m2, rE2[0] - rM2[0], rE2[1] - rM2[1], false);
    /* The doorway surround, whole and at its real height, standing on the floor: the arch and the jamb that the client draws in the alcove piece, whose
       mouldings run on from each other. It stops at the outside of its two jambs, with a black end to the moulding. Beside it, and above it, is just the wall.
       lo and hi are the surround's outer columns; the stub columns are the jamb that comes from the alcove piece. */
    const surround = (frame, raw, wall, lo, hi, stub) => {
        /* archRow: each column's first row of the surround itself (-1: just wall), so a garland can tell how much wall is left above the arch */
        /* wallPx: the pixels that are the wall round it, not the surround */
        const o = { w: frame.w, h: frame.h + WALL_ADD, rgba: Buffer.alloc(frame.w * (frame.h + WALL_ADD) * 4), archRow: new Int16Array(frame.w).fill(-1), wallPx: new Uint8Array(frame.w * (frame.h + WALL_ADD)) };
        const shift = wall === SEAMX ? phase * 16 : -phase * 16, base = wall === SEAMX ? 0 : 10, sx = x => x < base || x >= base + 128 ? x : base + (((x - base + shift) % 128) + 128) % 128;
        /* the piece is drawn on the wall's slant: a column further along is half as far up or down */
        const copyWall = (r, x) => { if (!wall) return; const X = sx(x), R = r + (wall === SEAMX ? (X - x) / 2 : -(X - x) / 2); if (X < wall.w && R >= 0 && R < wall.h) { wall.rgba.copy(o.rgba, (r * o.w + x) * 4, (R * wall.w + X) * 4, (R * wall.w + X + 1) * 4); o.wallPx[r * o.w + x] = 1; } };
        for (let x = 0; x < o.w; x++) {
            if (x < lo || x > hi) { for (let r = 0; r < o.h; r++) copyWall(r, x); continue; }
            const src = stub(x) ? raw : frame; let top = -1;
            for (let j = 0; j < src.h; j++) if (src.rgba[(j * src.w + x) * 4 + 3] >= 128) { top = j; break; }
            if (top < 0) continue;
            o.archRow[x] = top + WALL_ADD;
            for (let r = 0; r < o.h; r++) {
                const sy = r - WALL_ADD;
                if (sy < top) copyWall(r, x);
                else if (sy < src.h) { src.rgba.copy(o.rgba, (r * o.w + x) * 4, (sy * src.w + x) * 4, (sy * src.w + x + 1) * 4); if ((x === lo || x === hi) && sy < top + WALL_CAP) { const q = (r * o.w + x) * 4; o.rgba[q] = o.rgba[q + 1] = o.rgba[q + 2] = 0; o.rgba[q + 3] = 255; } }
            }
        }
        return o;
    };
    /* free: the arch alone, no wall round it, for the freestanding archway; plain: the stretch as wall only, no arch (behind a doorway drawn at
       another height than its wall, so the wall round it stays where the wall stands) */
    return { y: { alcove: tallPiece(eY, false), arch: surround(mY, eY, SEAMY, 28, 120, x => x >= 104), free: surround(mY, eY, null, 28, 120, x => x >= 104), plain: surround(mY, eY, SEAMY, Infinity, -Infinity, () => false) }, x: { alcove: tallPiece(eX, true), arch: surround(mX, eX, SEAMX, 17, 110, x => x <= 36), free: surround(mX, eX, null, 17, 110, x => x <= 36), plain: surround(mX, eX, SEAMX, Infinity, -Infinity, () => false) } };
})()), portalMemo.get(STYLE + phase));
/* how high the entrance's arch reaches over tile k (0-7) of its stretch: the top of its surround there, above the floor (-Infinity: only wall
   over that tile). The wall goes on above it, so a garland can hang across there (9 Nov 2026, his: the run stopped dead at the EXIT arch) */
function portalArchTop(axis, at, k, T) {
    const ph = ((at % 8) + 8) % 8, art = portalArt(ph)[axis].arch; let best = -Infinity;
    for (let i = 0; i < art.w; i++) {
        const r = art.archRow[i]; if (r < 0) continue;
        if (axis === "x" ? (i < 0 || i >= 128 || Math.floor(i / 16) !== k) : (i < 10 || i >= 138 || Math.floor((138 - i) / 16) !== k)) continue;
        best = Math.max(best, T - r + (axis === "x" ? i / 2 : (138 - i) / 2));
    }
    return best;
}
/* frameOnly: the arch without the wall its surround carries round it (art.wallPx), for a doorway standing lower or higher than its wall;
   clip: { art, dy }, only where that art (an arch, drawn dy rows further down) is solid: the plain wall drawn round such a doorway, never over its opening */
function drawPortal(w, axis, line, at, part, theatre, frameOnly, clip) {
    const b = w.b, T = w.wallTop, ph = ((at % 8) + 8) % 8, art = theatre === "tunnel" ? tunnelArt(ph, axis, part)      /* the original tunnel in the Events Gallery too, the gallery's own wall and dado round it (14 Nov 2026, his) */ : theatre ? theatreArt(ph, axis, part, T) : portalArt(ph)[axis][part];
    const p = axis === "x" ? w.S(at, line) : w.S(line, at), x0 = axis === "x" ? p[0] : p[0] - 138;
    /* the arch's own copy of the alcove's floor (a few pixels at the left jamb's foot): the tunnel's floor, as the alcove draws it. In the wall's
       palette it was a gold and tan dot on the floor (29 Nov 2026 scan: gallery 25,-18) */
    const alc = GHP && theatre === "tunnel" && part === "arch" ? portalArt(ph)[axis].alcove : null, alcFloor = q => alc && alc.w === art.w && alc.rgba[q + 3] >= 128 && alc.rgba[q] === art.rgba[q] && alc.rgba[q + 1] === art.rgba[q + 1] && alc.rgba[q + 2] === art.rgba[q + 2];
    /* the wall carries straight on either side, so its pieces' end posts aren't wanted */
    const i0 = axis === "x" ? 0 : 10, i1 = axis === "x" ? 128 : 138;
    for (let j = 0; j < art.h; j++) for (let i = i0; i < i1; i++) {
        const q = (j * art.w + i) * 4; if (art.rgba[q + 3] < 128) continue;
        if (frameOnly && art.wallPx && art.wallPx[j * art.w + i]) continue;
        if (clip) { const cj = j - clip.dy; if (cj >= 0 && cj < clip.art.h && clip.art.rgba[(cj * clip.art.w + i) * 4 + 3] < 128) continue; }
        /* solid black in the arch only ever hid the avatar in the client: it isn't drawn */
        if (part === "arch" && !art.rgba[q] && !art.rgba[q + 1] && !art.rgba[q + 2] && (i < 8 || i > art.w - 8)) continue;
        let c = [art.rgba[q], art.rgba[q + 1], art.rgba[q + 2]];
        /* the Events Gallery's tunnel floor is its own herringbone, shaded as the tunnel's parquet was (14 Nov 2026, his: "Floor is bugged") */
        const grp = GROUPS.get((c[0] << 16) | (c[1] << 8) | c[2]);
        if (GHP && theatre === "tunnel" && (part === "alcove" || (grp === "parquet" && alcFloor(q))) && (grp === "parquet" || (grp === undefined && (c[0] || c[1] || c[2]) && c[0] > c[2] && c[0] * .3 + c[1] * .59 + c[2] * .11 < 95))) {
            const rx = x0 + i - w.ox, ry = p[1] - T + j - w.oy + w.z, fx = (rx + 2 * ry) / 32, fy = (2 * ry - rx) / 32, deep = axis === "x" ? line - fy : line - fx, across = (axis === "x" ? fx : fy) - at - 2, k = Math.max(.42, Math.min(.95, .95 - .13 * deep)),      /* darker the further in, not the parquet's own stripes and joints */ wd = ghWood(fx * 16, fy * 16, false);
            /* only where it is the tunnel's floor: its inner walls share the parquet's colours, but they lie outside its footprint on the floor */
            if (across > -.4 && across < 4.4 && deep > -1.5 && deep < 4.6) c = [Math.round(wd[0] * k), Math.round(wd[1] * k), Math.round(wd[2] * k)];
            else if (GHP.h2) c = h2c(H2_WALL, c);
        }
        else if (GHP && GHP.h2) c = h2c(H2_WALL, c);      // Hallway II: the arch, its jambs and the alcove in the client's palette 2
        b.set(x0 + i, p[1] - T + j, c);
        if (art.glow && art.glow[j * art.w + i] && w.glowing) { const X = x0 + i, Y = p[1] - T + j; if (X >= 0 && Y >= 0 && X < b.w && Y < b.h) w.glowing[Y * b.w + X] = ((art.rgba[q] << 16) | (art.rgba[q + 1] << 8) | art.rgba[q + 2]) + 1; }
    }
    /* not a tunnel ("tunnel"): it has no lamp (10 Nov scan b, renderer 2) */
    if (theatre === true && part === "alcove" && w.lamps) { const tx = axis === "x" ? at + 4 : line + .4, ty = axis === "x" ? line + .4 : at + 4, lp = w.S(tx, ty); w.lamps.push({ free: true, tx, ty, lz: w.z, x: lp[0], y: lp[1] - 6, colour: "#ffb860" }); }
}

/* ---- a plain tunnel (10 Nov 2026, his: "a plain version of the entrance portal where the tiles inside the tunnel are walkable", the way
   into the Events Gallery). The entrance's own two pieces, the EXIT plaque and its vents taken off the beam over the opening: each column of
   the band they sat in refilled from the plain beam at its left end, a groove repeat (8 columns) along and down the beam's slant, so the
   grooves carry straight on. Walked through in the editor (editor.js, "tunnels"). map.tunnels: [{ id, level, axis, line, at, to }]. */
const tunnelMemo = new Map();
function tunnelArt(phase, axis, part) {
    const src = portalArt(phase)[axis][part]; if (part !== "arch") return src;
    const key = STYLE + phase + axis; if (tunnelMemo.has(key)) return tunnelMemo.get(key);
    const o = { w: src.w, h: src.h, rgba: Buffer.from(src.rgba), wallPx: src.wallPx, archRow: src.archRow }, Wd = o.w;
    const i0 = axis === "y" ? 42 : 33, i1 = axis === "y" ? 105 : 96, slope = axis === "y" ? -.5 : .5, cx = (i0 + i1) / 2, cj = 103, rowOf = i => Math.round(cj + slope * (i - cx));
    const P = 8, S0 = Math.round(cx - 40);
    /* the opening's own edge (its dark outline and rounded top corners) stays as it is: within 2px of the see-through opening (10 Nov scan b, renderer 5) */
    const clear = (i, j) => i < 0 || j < 0 || i >= Wd || j >= src.h || src.rgba[(j * Wd + i) * 4 + 3] < 128, nearOpening = (i, j) => { for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) if (Math.abs(u) + Math.abs(v) <= 2 && clear(i + u, j + v) && j + v > rowOf(i) - 14) return true; return false; };
    for (let i = Math.round(cx - 30); i <= Math.round(cx + 30); i++) { const sc = S0 + ((i - S0) % P), dj = Math.round((i - sc) * slope);
        for (let j = rowOf(i) - 14; j <= rowOf(i) + 8; j++) { const q = (j * Wd + i) * 4, p = ((j - dj) * Wd + sc) * 4; if (q < 0 || p < 0 || o.rgba[q + 3] < 128 || nearOpening(i, j)) continue; for (let k = 0; k < 4; k++) o.rgba[q + k] = src.rgba[p + k]; } }
    /* his shading on the frame and the bar over the opening, from the Theatredrome's (art/theatre-arch-patch.png, as theatreArt lays it): the bar's lit
       top edge, its dark underside and the frame's sides; not its gold lettering touches, which belong to the THEATREDROME board (14 Nov 2026, his) */
    let patch = null; try { patch = wallArt("i_theatre_arch_patch.png"); } catch (e) { patch = null; }
    if (patch) { const ref = portalArt(3).x.arch;
        /* ...nor the dark ink his patch has under one of those touches (two pixels below the "A" at 92,111): it is the lettering's shadow, and on a
           tunnel, with no board, it was a stray dark dot on the arch's right half (14 Nov scan, renderer 10). His file is left as it is */
        const goldAt = (a2, b) => { if (b < 0) return false; const q = (b * patch.w + a2) * 4; return patch.rgba[q + 3] >= 128 && patch.rgba[q] > 200 && patch.rgba[q + 1] > 140 && patch.rgba[q + 2] < 140; };
        for (let b = 0; b < patch.h; b++) for (let a2 = 0; a2 < patch.w; a2++) { const p = (b * patch.w + a2) * 4; if (patch.rgba[p + 3] < 128) continue;
            const pr = patch.rgba[p], pg = patch.rgba[p + 1], pb = patch.rgba[p + 2]; if (pr > 200 && pg > 140 && pb < 140) continue;      // the lettering's gold
            if (goldAt(a2, b - 1) || goldAt(a2, b - 2)) continue;
            const i = axis === "x" ? a2 : 136 - a2, j = axis === "x" ? b : b + 1; if (i < 0 || j < 0 || i >= Wd || j >= src.h) continue;
            const r0 = (b * ref.w + a2) * 4, h0 = (j * Wd + i) * 4; if (ref.rgba[r0 + 3] < 128 || src.rgba[h0 + 3] < 128 || ref.rgba[r0] !== src.rgba[h0] || ref.rgba[r0 + 1] !== src.rgba[h0 + 1] || ref.rgba[r0 + 2] !== src.rgba[h0 + 2]) continue;
            o.rgba[h0] = pr; o.rgba[h0 + 1] = pg; o.rgba[h0 + 2] = pb; } }
    tunnelMemo.set(key, o); return o;
}

/* ---- the Theatredrome entrance (8 Nov 2026, the owner's: "Using the entrance portal as a base, make a version of that which is just a
   non-functioning placeable item, that is an entrance to the Theatredrome ... add in some curtains inside the tunnel, and make a bit of the
   Theatredrome's carpet poking out from the tunnel too. The exit sign at the top would need to be changed").
   The entrance's own two pieces, changed: the tunnel's floor is the Theatredrome's red carpet, which carries on a tile out onto the hallway
   floor (theatreCarpetAt, from the floor pass); the Theatredrome's blue-grey stage curtains (his pick, from the client's esirippu) hang across
   the tunnel, parted; and the EXIT plaque and its vents are one long plaque saying THEATREDROME. map.theatres: [{ level, axis, line, at }]. */
const TC = { edge: [52, 14, 6], gold: [201, 132, 46], goldDk: [150, 88, 30], inner: [74, 14, 8], core: [116, 18, 12], core2: [100, 14, 9] };
/* the carpet at a point, in tiles across the opening (0 to 4) and in from the wall (negative: out on the hallway floor) */
function theatreCarpet(across, depth, a, b) {
    /* its front edge a tile inside the opening, two back from where it first was (his, 8 Nov) */
    if (across < .25 || across > 3.75 || depth < 1) return null;
    const d = Math.min(across - .25, 3.75 - across, depth - 1) * 16;
    if (d < 1) return TC.edge; if (d < 2) return TC.goldDk; if (d < 3.5) return TC.gold; if (d < 4.5) return TC.inner;
    return ((a + b) & 1) ? TC.core : TC.core2;
}
/* the floor pass: the tile out in front of a Theatredrome entrance */
function theatreCarpetAt(list, X, Y, dx, dy) {
    const fa = X + (dx + 2 * dy) / 32, fb = Y + (2 * dy - dx) / 32, a = Math.floor(fa * 16), b = Math.floor(fb * 16);
    for (const q of list) { const across = q.axis === "y" ? fb - q.at - 2 : fa - q.at - 2, depth = q.axis === "y" ? q.line - fa : q.line - fb; if (depth > 4 || depth < -1) continue; const c = theatreCarpet(across, depth, a, b); if (c) return c; }
    return null;
}
const THEATRE_FONT = { T: ["###", ".#.", ".#.", ".#.", ".#."], H: ["#.#", "#.#", "###", "#.#", "#.#"], E: ["###", "#..", "##.", "#..", "###"], A: [".#.", "#.#", "###", "#.#", "#.#"], R: ["##.", "#.#", "##.", "#.#", "#.#"], D: ["##.", "#.#", "#.#", "#.#", "##."], O: [".#.", "#.#", "#.#", "#.#", ".#."], M: ["#.#", "###", "###", "#.#", "#.#"] };
const theatreMemo = new Map();
function theatreArt(phase, axis, part, T) {
    const key = STYLE + phase + axis + part + T; if (theatreMemo.has(key)) return theatreMemo.get(key);
    const src = portalArt(phase)[axis][part], o = { w: src.w, h: src.h, rgba: Buffer.from(src.rgba) }, W = o.w, H = o.h, at = (i, j) => (j * W + i) * 4, glow = o.glow = new Uint8Array(W * H);
    const put = (i, j, c) => { if (i < 0 || j < 0 || i >= W || j >= H) return; const q = at(i, j); if (o.rgba[q + 3] < 128) return; o.rgba[q] = c[0]; o.rgba[q + 1] = c[1]; o.rgba[q + 2] = c[2]; };
    const isFloor = (i, j) => { const q = at(i, j); if (src.rgba[q + 3] < 128) return false; const r = src.rgba[q], g = src.rgba[q + 1], b = src.rgba[q + 2], l = r * .3 + g * .59 + b * .11; return l > 95 && r > g && g > b && r - b > 40; };
    /* the piece's pixel as a point on the floor, in tiles from the portal's own point */
    const floorAt = (i, j) => { const sx = axis === "x" ? i : i - 138, sy = j - T, m = sx / 16, p = sy / 8; return [(m + p) / 2, (p - m) / 2]; };
    const across = (dX, dY) => axis === "y" ? dY - 2 : dX - 2, depth = (dX, dY) => axis === "y" ? -dX : -dY;
    const i0 = axis === "y" ? 42 : 33, i1 = axis === "y" ? 105 : 96;
    if (part === "alcove") {
        /* how far into the tunnel the curtain hangs: just behind the carpet's front edge, so its hem rests on the carpet all the way across
           (9 Nov, his: at 2.5 tiles in, the tunnel's own side wall showed under it as a big gap) */
        const CD = 1.25;
        /* his curtains (below) hang open, so there's no closed curtain for light to spill from under: the warm glow on the tunnel floor went with the
           drawn ones, and with his it lay in the gap between them, orange by day and grey at night (9 Nov 2026, his: "a strange grey/glow") */
        const hisCurtains = (() => { try { return !!wallArt("i_theatre_curtains.png"); } catch (e) { return false; } })();
        /* the carpet, where the tunnel's floor is */
        const floorTop = new Map();
        /* where the tunnel's floor starts in each column: its first floor-coloured pixel, smoothed over the columns either side so a groove can't leave a drip of curtain */
        const first = new Map(); for (let j = 128; j < H; j++) for (let i = 0; i < W; i++) if (!first.has(i) && isFloor(i, j)) first.set(i, j);
        for (const i of first.keys()) { const near = []; for (let k = -3; k <= 3; k++) if (first.has(i + k)) near.push(first.get(i + k)); near.sort((p, q) => p - q); floorTop.set(i, near[Math.floor(near.length / 2)]); }
        for (let i = 0; i < W; i++) if (floorTop.has(i)) for (let j = floorTop.get(i); j < H; j++) { const [dX, dY] = floorAt(i, j), c = theatreCarpet(across(dX, dY), depth(dX, dY), Math.floor((axis === "y" ? dY : dX) * 16), Math.floor((axis === "y" ? dX : dY) * 16)); if (c) put(i, j, c);
            /* light spilling from under the curtain onto the floor in front of it, warm, fading over 8 rows (his, 8 Nov: "a soft glow coming from under the curtains") */
            const ac = across(dX, dY), t = ((-1) * (depth(dX, dY) - CD)) * 16 - 3;
            if (!hisCurtains && t > -1 && t <= 11 && ac > .1 && ac < 3.9) { const q = at(i, j); if (o.rgba[q + 3] < 128) continue; const a2 = .72 * Math.pow(1 - Math.max(0, t - 1) / 11, 1.5) * Math.min(1, (ac - .1) * 4, (3.9 - ac) * 4); o.rgba[q] = Math.round(o.rgba[q] + (255 - o.rgba[q]) * a2); o.rgba[q + 1] = Math.round(o.rgba[q + 1] + (184 - o.rgba[q + 1]) * a2); o.rgba[q + 2] = Math.round(o.rgba[q + 2] + (96 - o.rgba[q + 2]) * a2); if (a2 > .12) glow[j * W + i] = 1; } }
        /* The theatre's light coming out through the tunnel (9 Nov 2026, his: "a more natural glow coming from the whole tunnel"; then "it's just
           making the inside a different colour"). A light, not a tint: it shines from the far end of the tunnel, low, where the theatre is, and
           falls off with distance, so the back is bright and warm and it fades to nothing by the mouth, with no edge where the tunnel starts.
           Each surface is lit by it in its own colour (brightened, warmer), never painted over; floor nearer the light catches more than the
           walls. Where it's strong it stays lit at night, so the tunnel glows in a dark hall. His curtains go over it, unlit. */
        if (hisCurtains) { const archArt = portalArt(phase)[axis].arch, mid = Math.round((i0 + i1) / 2), lx = mid, ly = (floorTop.has(mid) ? floorTop.get(mid) : 160) - 20, AX = (i1 - i0) * .75, AY = 40, TINT = [1, .8, .55];
            for (let i = i0 - 1; i <= i1 + 1; i++) {
                let j0 = null; for (let j = 40; j < H; j++) { const q = at(i, j); if (archArt.rgba[q + 3] < 128 && src.rgba[q + 3] >= 128) { j0 = j; break; } } if (j0 === null) continue;
                const u = (i - i0) / (i1 - i0), side = Math.max(0, Math.min(1, u * 6, (1 - u) * 6)), ft = floorTop.has(i) ? floorTop.get(i) : H;
                for (let j = j0; j < H; j++) { const q = at(i, j); if (o.rgba[q + 3] < 128 || archArt.rgba[q + 3] >= 128) continue;
                    let mouth = Math.min(1, (j - j0) / 12), onFloor = 1; if (j >= ft) { const [dX, dY] = floorAt(i, j), dp = depth(dX, dY); if (dp <= 0) break; mouth = Math.min(1, dp / 2.2); onFloor = .85; }
                    const ex = (i - lx) / AX, ey = (j - ly) / (j >= ly ? AY * 1.5 : AY), k = Math.min(1, .8 * Math.exp(-(ex * ex + ey * ey) * .8) * mouth * side * onFloor); if (k < .02) continue;
                    for (let c = 0; c < 3; c++) o.rgba[q + c] = Math.min(255, Math.round(o.rgba[q + c] * (1 + k * .95 * TINT[c]) + k * 26 * TINT[c]));
                    if (k > .22) glow[j * W + i] = 1; } } }
        /* The curtains are his art since 9 Nov 2026 (art/theatre-curtains.png, his redraw in burgundy with gold cord tie-backs, drawn on a
           156 by 248 canvas 14 left and 14 above this piece on the "x" way; the other way is the same picture mirrored, 150 - x across, 13 up).
           Between them, the tunnel as it is. The cloth drawn in code before stays below, for a map that has no curtain picture. */
        let curt = null; try { curt = wallArt("i_theatre_curtains.png"); } catch (e) { curt = null; }
        if (curt) { for (let y = 0; y < curt.h; y++) for (let x = 0; x < curt.w; x++) { const p = (y * curt.w + x) * 4; if (curt.rgba[p + 3] < 128) continue;
                const i = axis === "x" ? x - 14 : 150 - x, j = axis === "x" ? y - 14 : y - 13; if (i < 0 || j < 0 || i >= W || j >= H) continue; const q = at(i, j); if (o.rgba[q + 3] < 128) continue;
                o.rgba[q] = curt.rgba[p]; o.rgba[q + 1] = curt.rgba[p + 1]; o.rgba[q + 2] = curt.rgba[p + 2]; } }
        else {
        /* The curtain (his, 8 Nov: "high quality isometric pixel art"; "the drapes don't reach the floor ... could look more isometric";
           9 Nov: "closer to the floor, and held open with a rope"). A stage curtain hung on a plane parallel to the wall, CD into the tunnel,
           drawn as cloth in its own flat frame (u across, h up from the floor) laid onto that plane, so its hem slopes as the wall does and its
           folds stand upright. Two halves, drawn apart: each sweeps from the middle up under the arch down to a gold rope tie-back at its
           outer side, is gathered tight there, and flares out again to the floor, as theatre drapes are held open. Between them you see the
           tunnel itself. Colours: the Theatredrome's own blue-grey curtain (esirippu),
           shaded the client's way: flat tones, dithered only at a step. */
        const RAMP = [[20, 28, 38], [29, 41, 54], [40, 57, 72], [54, 76, 93], [71, 97, 115], [92, 122, 140], [116, 146, 162]];
        const GOLD = { k: [44, 26, 8], d: [138, 94, 30], m: [206, 160, 64], l: [246, 214, 128] };
        const BAYER2 = [[0, 2], [3, 1]], mid = (i0 + i1) / 2, Wd = i1 - i0;
        const tone = (v, i, j) => { v = Math.max(0, Math.min(RAMP.length - 1.001, v)); const lo = Math.floor(v), f = v - lo; return RAMP[(f > .38 && f < .62) ? (BAYER2[j & 1][i & 1] < 2 ? lo : lo + 1) : Math.round(v)]; };
        /* the floor under the curtain's line in each column */
        const footOf = i => { const m = (axis === "x" ? i : i - 138) / 16; return Math.round(T + 8 * (axis === "y" ? -2 * CD - m : m - 2 * CD)); };
        /* how much of the curtain shows under the arch: from its hem up to the arch's lower edge, measured in the middle */
        const arch = portalArt(phase)[axis].arch, visTop = i => { for (let j = 40; j < H; j++) { const q = at(i, j); if (arch.rgba[q + 3] < 128 && src.rgba[q + 3] >= 128) return j; } return null; };
        const mi = Math.round(mid), HV = footOf(mi) + 3 - (visTop(mi) || footOf(mi) - 44);
        /* each half's inner edge at height h above the floor, as a share of the half's width from its outer side: gathered to G at the tie,
           sweeping up to meet the other half just above the arch's edge, flaring to F at the floor */
        const HT = Math.round(HV * .4), G = .26, F = .38;
        const edgeAt = h => h >= HT ? G + (1 - G) * Math.pow(Math.min(1, (h - HT) / (HV + 3 - HT)), 1.7) : G + (F - G) * Math.pow((HT - h) / HT, 1.3);
        /* between the curtains: the tunnel itself, as it is, its carpet running in (9 Nov, his: "transparent between the curtains") */
        for (let i = i0 - 2; i <= i1 + 2; i++) {
            const foot = footOf(i) + 3, u = Math.max(0, Math.min(1, (i - i0) / Wd)), right = u >= .5, w = right ? (1 - u) * 2 : u * 2;
            for (let j = Math.max(0, foot - HV - 8); j <= foot && j < H; j++) {
                const q = at(i, j); if (o.rgba[q + 3] < 128) continue;
                const h = foot - j, e = edgeAt(h);
                if (w > e + .02) {
                    /* past the curtain; a soft shadow just inside each edge, where the cloth stands off it */
                    if (j >= foot) continue;
                    if (w < e + .09) { const q2 = at(i, j); put(i, j, [o.rgba[q2] * .6, o.rgba[q2 + 1] * .6, o.rgba[q2 + 2] * .6].map(Math.round)); } continue;
                }
                /* the cloth: its folds bunch into the gathered width, so they crowd together at the tie and fan out above and below it */
                const x = Math.min(1, w / Math.max(.05, e)), ph = x * 4 + .18 * Math.sin(x * 9.3 + (right ? 1.7 : 0)) + .1 * Math.sin(x * 23) + (right ? .5 : 0), c = Math.cos(2 * Math.PI * ph);
                const dip = c > .3 ? 0 : 1, hem = foot - dip;
                if (j > hem) continue;
                if (j === hem) { put(i, j, RAMP[1]); continue; }
                if (j === hem - 1) { put(i, j, c > 0 ? RAMP[5] : RAMP[4]); continue; }
                /* the inner edge, a lit selvedge along it */
                if (w > e - .035) { put(i, j, RAMP[5]); continue; }
                /* the gold rope: a twisted cord round the gathered cloth, dipping a little to the inside */
                const cord = HT + Math.round(1.5 * x);
                if (h === cord + 1 || h === cord - 2) { put(i, j, GOLD.k); continue; }
                if (h === cord || h === cord - 1) { put(i, j, ((i + h) & 1) ? (h === cord ? GOLD.l : GOLD.m) : (h === cord ? GOLD.m : GOLD.d)); continue; }
                if (c > .92) { put(i, j, RAMP[6]); continue; }
                if (c < -.86) { put(i, j, RAMP[0]); continue; }
                /* lit from the front and the left; deeper in the creases where the rope pinches it, a touch darker towards the floor */
                const pinch = Math.max(0, 1 - Math.abs(h - HT) / 7), light = 3.2 + 2.1 * c * (1 - .35 * pinch) - .9 * Math.pow(1 - h / HV, 2) - 1.1 * pinch;
                put(i, j, tone(light, i, j));
            }
        }
        /* the tassel, hanging from the rope's knot at each half's inner edge: the knot, the tassel's head, its fringe */
        for (const right of [false, true]) {
            const e = edgeAt(HT), uu = right ? 1 - e / 2 : e / 2, ki = Math.round(i0 + uu * Wd) + (right ? 1 : -1), foot = footOf(ki) + 3, kj = foot - HT - 2;
            const rows = [[0, [-1, 1]], [1, [-1, 1]], [2, [0, 0]], [3, [-1, 1]], [4, [-1, 1]], [5, [-2, 2]], [6, [-2, 2]], [7, [-2, 2]], [8, [-2, 2]], [9, [-1, 1]]];
            for (const [r, [x0, x1]] of rows) for (let x = x0 - 1; x <= x1 + 1; x++) put(ki + x, kj + r, GOLD.k);
            for (const [r, [x0, x1]] of rows) for (let x = x0; x <= x1; x++) put(ki + x, kj + r, r < 5 ? (x < 0 || (x === 0 && r < 2) ? GOLD.l : x > 0 ? GOLD.d : GOLD.m) : ((ki + x) & 1 ? GOLD.m : x < 0 ? GOLD.l : GOLD.d));
        }
        }
    } else {
        /* the plaque: along the beam over the opening, where EXIT and its vents were */
        const slope = axis === "y" ? -.5 : .5, cx = (i0 + i1) / 2, cj = 103, rowOf = i => Math.round(cj + slope * (i - cx));
        /* a marquee board right across the beam, with a row of little lit bulbs along its top and its foot (his: a Theatredrome version of the EXIT sign) */
        const p0 = Math.round(cx - 44), p1 = Math.round(cx + 44), sideRows = [-7, -3, 1];
        for (let i = p0; i <= p1; i++) { const r = rowOf(i); for (let j = r - 12; j <= r + 6; j++) { const edge = j === r - 12 || j === r + 6 || i === p0 || i === p1, bulbRow = j === r - 10 || j === r + 4, bulb = bulbRow && i > p0 + 2 && i < p1 - 2 && (i - p0) % 4 === 2;
            /* and down each end, between the top row and the bottom one */
            const sideCol = i === p0 + 2 || i === p1 - 2, sideBulb = sideCol && sideRows.includes(j - r), sideStrip = (i === p0 + 2 || i === p1 - 2) && j > r - 10 && j < r + 4;
            put(i, j, edge ? [26, 14, 8] : bulb || sideBulb ? [255, 236, 170] : (bulbRow && (i - p0) % 4 !== 2) || sideStrip ? [86, 52, 26] : j === r - 11 || j === r + 5 ? [118, 74, 36] : [58, 32, 18]);
            if (bulb || sideBulb) glow[j * W + i] = 1; } }
        /* in order round the board, for the page's slow chase (live-theatre.js) */
        const top = [], right = [], bottom = [], left = [];
        for (let i = p0 + 3; i < p1 - 2; i++) if ((i - p0) % 4 === 2) { top.push([i, rowOf(i) - 10]); bottom.push([i, rowOf(i) + 4]); }
        for (const d of sideRows) { right.push([p1 - 2, rowOf(p1 - 2) + d]); left.push([p0 + 2, rowOf(p0 + 2) + d]); }
        o.bulbs = [...top, ...right, ...bottom.reverse(), ...left.reverse()];
        const word = "THEATREDROME", glyphs = [...word].map(ch => require("./hw.js").VOL.v[ch]), tw = glyphs.reduce((n, g) => n + g.w, 0); let x = Math.round(cx - tw / 2);
        const ink = [];
        for (const g of glyphs) { g.rows.forEach((r, j) => { for (let k = 0; k < r.length; k++) if (r[k] === "1") ink.push([x + k - 1, j]); }); x += g.w; }
        /* a row higher than first drawn (9 Nov 2026, his redraw: the lettering up 1px on the board) */
        for (const [px, j] of ink) put(px, rowOf(px) - 10 + j + 1, [24, 12, 6]);
        for (const [px, j] of ink) { put(px, rowOf(px) - 10 + j, [246, 204, 104]); glow[(rowOf(px) - 10 + j) * W + px] = 1; }
        /* his shading on the frame and the bar over the board (9 Nov 2026, art/theatre-arch-patch.png, made against the "x" way at phase 3):
           the other way mirrored, 136 - x across and a row down; each pixel only where the plain arch under it is what it was drawn over */
        let patch = null; try { patch = wallArt("i_theatre_arch_patch.png"); } catch (e) { patch = null; }
        if (patch) { const ref = portalArt(3).x.arch, here = portalArt(phase)[axis].arch;
            for (let b = 0; b < patch.h; b++) for (let a2 = 0; a2 < patch.w; a2++) { const p = (b * patch.w + a2) * 4; if (patch.rgba[p + 3] < 128) continue;
                const i = axis === "x" ? a2 : 136 - a2, j = axis === "x" ? b : b + 1; if (i < 0 || j < 0 || i >= W || j >= H) continue;
                const r0 = (b * ref.w + a2) * 4, h0 = (j * here.w + i) * 4; if (ref.rgba[r0 + 3] < 128 || here.rgba[h0 + 3] < 128 || ref.rgba[r0] !== here.rgba[h0] || ref.rgba[r0 + 1] !== here.rgba[h0 + 1] || ref.rgba[r0 + 2] !== here.rgba[h0 + 2]) continue;
                put(i, j, [patch.rgba[p], patch.rgba[p + 1], patch.rgba[p + 2]]); } }
    }
    theatreMemo.set(key, o); return o;
}

/* ---- the freestanding archway: render/archway.js (27 Nov 2026) draws it now, as a real object, not this file's entrance arch stretched ---- */

/* A small wall light to match the globe lamp: a little antique bronze plate, a short curved arm, a cup and a round glass globe.
   at(u, h) is a point on the wall; out is which way the wall faces on screen. */
const SG = { plate: ["3a2110", "6e4524", "ab7a44"], arm: ["54321a", "8c5c30"], cup: ["6e4524", "cc9f66"] };
function smallGlobe(w, at, out, o) {
    o = o || {};
    if (!o.drawn) {
        /* his picture, if there is one */
        const art = FloorLamps.wallLight(out, !!w.lightsOff || !!o.dead, o.colour, !!o.back);
        if (art) {
            const a0 = at(0, 0), bb = w.b;
            for (const [dx, dy, c, glass] of art) {
                const X = a0[0] + dx, Y = a0[1] + dy; bb.set(X, Y, c);
                if (X >= 0 && Y >= 0 && X < bb.w && Y < bb.h) { const v = ((c[0] << 16) | (c[1] << 8) | c[2]) + 1; if (w.keep) w.keep[Y * bb.w + X] = v; if (glass && w.glowing) w.glowing[Y * bb.w + X] = v; }
            }
            return;
        }
    }
    const b = w.b, A = at(0, 0), hx = h => { const v = parseInt(h, 16); return [v >> 16, (v >> 8) & 255, v & 255]; };
    const paint = (X, Y, c, glow) => { b.set(X, Y, c); if (X >= 0 && Y >= 0 && X < b.w && Y < b.h) { const v = ((c[0] << 16) | (c[1] << 8) | c[2]) + 1; if (w.keep) w.keep[Y * b.w + X] = v; if (glow && w.glowing) w.glowing[Y * b.w + X] = v; } };
    const solid = (cells, colour) => {
        const seen = new Set(cells.map(q => q[0] + "," + q[1]));
        for (const [X, Y] of cells) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!seen.has((X + dx) + "," + (Y + dy))) paint(X + dx, Y + dy, [0, 0, 0]);
        for (const q of cells) paint(q[0], q[1], colour(q[0], q[1], q));
    };
    /* the plate on the wall, following its slant */
    if (!o.back) { const plate = []; for (let u = -1; u <= 1; u++) for (let h = -3; h <= 3; h++) if (Math.abs(u) + Math.abs(h) < 4) { const P = at(u, h); plate.push([P[0], P[1], u, h]); }
    solid(plate, (X, Y, q) => hx(SG.plate[q[3] >= 2 ? 2 : q[2] * out < 0 ? 2 : q[2] === 0 ? 1 : 0])); }
    /* the arm: out and down from the plate, up into the cup */
    const cx = A[0] + out * 8, cup = A[1] - (o.back ? 5 : 1), arm = new Map(), endY = o.back ? -3 : 1, bendY = o.back ? 2 : 5;
    for (let t = 0; t <= 1.0001; t += .03) { const m = 1 - t, X = A[0] + Math.round(2 * m * t * out * 4 + t * t * out * 8), Y = A[1] + Math.round(2 * m * t * bendY + t * t * endY); arm.set(X + "," + Y, [X, Y]); }
    solid([...arm.values()], (X) => hx(SG.arm[(X - A[0]) * out < 4 ? 0 : 1]));
    /* the globe, a true circle, with the cup over its foot */
    const R = 3.5, Y0 = cup - 5, ball = [], lit = !w.lightsOff && !o.dead, ramp = lit ? FloorLamps.GLOBE_LIT : FloorLamps.GLOBE_OFF;
    for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { if (i * i + j * j <= R * R) ball.push([cx + i, Y0 + j, i, j]); }
    solid(ball, (X, Y, q) => {
        const nx = q[2] / R, ny = -q[3] / R, nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
        const t = lit ? .1 + .85 * nz * nz + .1 * Math.max(0, -nx * .6 + ny * .6) : .2 + .5 * Math.max(0, -nx * .6 + ny * .6 + nz * .5) + (q[2] === -1 && q[3] === -2 ? .5 : 0);
        const c = ramp[Math.max(0, Math.min(ramp.length - 1, Math.round(t * (ramp.length - 1))))];
        return lit && o.colour ? FloorLamps.tintGlow(c, o.colour) : c;
    });
    for (const q of ball) { const X = q[0], Y = q[1], p = (Y * b.w + X) * 4; if (X >= 0 && Y >= 0 && X < b.w && Y < b.h && w.glowing) w.glowing[Y * b.w + X] = ((b.d[p] << 16) | (b.d[p + 1] << 8) | b.d[p + 2]) + 1; }
    const cupCells = []; for (let i = -2; i <= 2; i++) cupCells.push([cx + i, cup]); cupCells.push([cx - 1, cup + 1], [cx, cup + 1], [cx + 1, cup + 1]);
    solid(cupCells, X => hx(SG.cup[X < cx ? 1 : 0]));
}
/* on a pillar, one of its two faces: l is the lit face to the left, r the shaded one to the right. They lean as the room does. */
function pillarLight(w, tx, ty, face, colour, up) {
    /* l and r: the faces towards you. bl and br: the two turned away, 8 rows further up the pillar's diamond, drawn before the pillar so it hides their fixing. */
    const a = w.S(tx, ty), back = face[0] === "b", left = face.endsWith("l"), X = a[0] + (left ? -4 : 6), Y = a[1] + 8 - 102 + 44 - (back ? 8 : 0) - (up || 0), at = (u, h) => [X + u, Y + (left ? 1 : -1) * Math.floor(u / 2) - h];
    w.sprites.push({ depth: tx + ty + (back ? -.05 : .05), ftx: tx, fty: ty, draw: () => smallGlobe(w, at, left ? -1 : 1, { colour, back }) });
    const off = { l: [.5, 1.1], r: [1.1, .5], bl: [-.1, .5], br: [.5, -.1] }[face] || [.5, .5];
    w.lamps.push({ free: true, x: X, y: Y, tx: tx + off[0], ty: ty + off[1], colour, lz: w.z });
}

/* ---- half walls ----
   Where a floor drops to a lower part of itself, the real hallways show a low panelled wall with a rail along the top, which is
   the client's own wall_lower pieces. The piece is 8 tiles of panel plus a 6px end, and repeats from fixed points on the map. */
const LOW_PIECES = { x: piece("wall_lower_left"), y: piece("wall_lower_right") }, HALF_WALL = 48;
let LOWX = LOW_PIECES.x, LOWY = LOW_PIECES.y;      // Hallway II's when the map has that look (useStyle)
/* which column of the piece: the panelling repeats every 4, and the piece's very ends have a black edge that mustn't repeat */
const lowX = at => 4 + (((at % 120) + 120) % 120), lowY = at => 10 + (((-at % 120) + 120) % 120);
const firstRow = (im, i) => { for (let j = 0; j < im.h; j++) if (im.rgba[(j * im.w + i) * 4 + 3] >= 128) return j; return -1; };
const lastRow = (im, i) => { for (let j = im.h - 1; j >= 0; j--) if (im.rgba[(j * im.w + i) * 4 + 3] >= 128) return j; return -1; };
function halfWallColumn(b, im, i, sx, sy, drop) {
    const r0 = firstRow(im, i), r1 = lastRow(im, i); if (r0 < 0) return;
    /* the rail goes down to the black line under it, so that line is never taken for panelling and repeated halfway down */
    let keepTop = 6; for (let r = r0 + 2; r < Math.min(r1, r0 + 10); r++) { const q = (r * im.w + i) * 4; if (im.rgba[q + 3] >= 128 && im.rgba[q] + im.rgba[q + 1] + im.rgba[q + 2] < 20) { keepTop = r - r0 + 1; break; } }
    const tall = r1 - r0 + 1, keepEnd = Math.min(Math.max(0, tall - keepTop), 6);
    for (let k = 0; k < drop; k++) {
        /* the rail at the top, the foot at the bottom, and the panels repeat between, however deep the drop */
        const r = k < keepTop ? r0 + k : k >= drop - keepEnd ? r1 - (drop - 1 - k) : r0 + keepTop + ((k - keepTop) % Math.max(1, tall - keepTop - keepEnd));
        const q = (r * im.w + i) * 4; if (im.rgba[q + 3] < 128) continue;
        b.set(sx, sy + k, [im.rgba[q], im.rgba[q + 1], im.rgba[q + 2]]);
    }
}

/* The far end of a low wall, where it starts on its own: the client's own first columns, where the rail runs on past the panelling. Columns that are only rail are drawn as they are. */
function lowWallStart(b, im, cols, anchor, Q, H) {
    const a = firstRow(im, anchor);
    cols.forEach(([i, sx]) => {
        const r0 = firstRow(im, i), r1 = lastRow(im, i); if (r0 < 0) return;
        const sy = Q[1] - H + r0 - a;
        if (r1 - r0 < 10) { for (let r = r0; r <= r1; r++) { const q = (r * im.w + i) * 4; if (im.rgba[q + 3] >= 128) b.set(sx, sy + r - r0, [im.rgba[q], im.rgba[q + 1], im.rgba[q + 2]]); } }
        else halfWallColumn(b, im, i, sx, sy, H - (r0 - a));
    });
}

/* ---- retaining walls ----
   Where a floor drops, the edge is a real wall exactly as tall as the drop, built the way every wall is. From the floor up: the wood panelling, always
   its full height (a very low wall just shows less of it), then wallpaper, the only part that changes with the height. At the top it meets the floor
   above with the same moulding any wall has under a floor, so it sits cleanly under it. A door makes its whole straight stretch tall enough to hold it;
   that wall stands above the floor behind, so it ends in the wall's own cap. */
const DOOR_WALL = 80, WALL_CAP = 13;
const FLOOR_EDGE = ["000000", "af6947", "925030", "925030", "7d4122", "7d4122", "712f16", "000000", "5a1a06", "450e00", "450e00", "000000"].map(hex);
const railMemo = new Map();
function railRow(im, i) {
    const key = STYLE + (im === TALLX ? "x" : im === TALLY ? "y" : im === SEAMX ? "sx" : "sy") + i; if (railMemo.has(key)) return railMemo.get(key);
    let r = firstRow(im, i) + WALL_CAP + 8;
    for (; r < im.h; r++) { const q = (r * im.w + i) * 4; if (im.rgba[q + 3] >= 128 && !im.rgba[q] && !im.rgba[q + 1] && !im.rgba[q + 2]) break; }
    railMemo.set(key, r - 3); return r - 3;
}
function shortWallColumn(b, im, i, floorRow, sx, fy, H, capped) {
    if (GHP && !capped && H <= GH_EDGE_MAX) { ghEdgeColumn(b, sx, fy, H); return; }      // the Events Gallery: a low drop is the floor's own edge
    const top = firstRow(im, i); if (top < 0) return;
    const rail = railRow(im, i), wood = floorRow - rail + 1, edge = capped ? 0 : FLOOR_EDGE.length;
    for (let k = 0; k < H; k++) {
        const fromTop = H - 1 - k;
        if (fromTop < edge) { b.set(sx, fy - k, FLOOR_EDGE[fromTop]); continue; }
        const src = k < wood ? floorRow - k : rail - 1 - (k - wood);
        if (src < 0 || src >= im.h) continue;
        const q = (src * im.w + i) * 4; if (im.rgba[q + 3] < 128) continue;
        b.set(sx, fy - k, [im.rgba[q], im.rgba[q + 1], im.rgba[q + 2]]);
    }
    if (capped) for (let n = 0; n < WALL_CAP; n++) { const q = ((top + n) * im.w + i) * 4; if (im.rgba[q + 3] < 128) continue; b.set(sx, fy - H - WALL_CAP + 1 + n, [im.rgba[q], im.rgba[q + 1], im.rgba[q + 2]]); }
}

/* ---- the plan ---- */
/* d: doors in order, ["x", at] on the back wall, ["y", at] on the left wall.
   l: sconces, same form. props: scenery. band: carpet edges across y; null for bare floor. */
const WALL_ADD = 49, Z1 = 114 + WALL_ADD;
function tallPiece(im, right, top) {
    const o = { w: im.w, h: im.h + WALL_ADD, rgba: Buffer.alloc(im.w * (im.h + WALL_ADD) * 4) };
    const TOP = top === undefined ? 16 : top, P = 32;
    for (let x = 0; x < im.w; x++) {
        const sh = right ? Math.floor(x / 2) : Math.floor((im.w - 1 - x) / 2);
        for (let r = 0; r < o.h; r++) {
            const rel = r - sh;
            const src = rel < TOP ? rel : rel < TOP + WALL_ADD ? TOP + ((rel - TOP) % P) : rel - WALL_ADD;
            const sy = src + sh; if (sy < 0 || sy >= im.h) continue;
            im.rgba.copy(o.rgba, (r * o.w + x) * 4, (sy * im.w + x) * 4, (sy * im.w + x + 1) * 4);
        }
    }
    return o;
}
let TALLX = tallPiece(piece("wall_upper_right_basic"), true), TALLY = tallPiece(piece("wall_upper_left_basic"), false);
/* The piece's first columns are cut on a slant for the corner it would start in, which leaves a notch in the wall's top every
   8 tiles. Along the wall everything repeats 64 across and 32 down, so those columns are redrawn from further along it. A wall's
   true start still uses the client's own slanted cut. */
function seamless(im, right) {
    const o = { w: im.w, h: im.h, rgba: Buffer.from(im.rgba), above: {} }, N = 26, POST = 10, W = im.w - POST;
    /* both ends of the 128 columns of wall: x's run 0..127 with the post after, y's 10..137 with the post before */
    const first = right ? 0 : POST;
    for (let k = 0; k < N; k++) for (const [i, from] of [[first + k, first + k + 64], [first + W - 1 - k, first + W - 1 - k - 64]]) {
        const rise = (from - i) / 2 * (right ? 1 : -1);          // along the x wall the top falls to the right; along the y wall it climbs
        for (let r = 0; r < im.h; r++) {
            const R = r + rise; if (R < 0 || R >= im.h) continue;
            const q = (R * im.w + from) * 4;
            im.rgba.copy(o.rgba, (r * im.w + i) * 4, q, q + 4);
        }
        /* the slant runs the top of these columns off the top of the piece: those rows are kept beside it */
        for (let r = -Math.abs(rise); r < 0; r++) { const R = r + rise; if (R < 0 || R >= im.h) continue; const q = (R * im.w + from) * 4; if (im.rgba[q + 3] < 128) continue; (o.above[i] = o.above[i] || []).push([r, im.rgba[q], im.rgba[q + 1], im.rgba[q + 2]]); }
    }
    return o;
}
let SEAMX = seamless(TALLX, true), SEAMY = seamless(TALLY, false);

/* ---- the Game Hall style (12 Nov 2026, the Events Gallery: his, from the Habbo Origins Game Hall lobby, in green) ----
   A map with style "gamehall" (its colours in map.gh) is drawn with the Hallway's own wall pieces made over row by row, so every wall, end
   post, stair wall and doorway keeps its exact shape: the wallpaper becomes one flat paint with a lighter tone picked out 1 in 4 along the
   wall's slope (the far wall a shade darker); the wainscot becomes the lobby's ribbed walnut dado, a moulded rail along its top and a plain
   skirting board at its foot; the cap is walnut. The floor is stone tiles with a grout line, rugs are Habbo's own woven pile with a dark edge
   and a single cream thread, and a tunnel is a walnut doorway. None of it applies to the Hallways, which are drawn exactly as before. */
let STYLE = "", GHP = null;
const HW_PIECES = { tallX: TALLX, tallY: TALLY, seamX: SEAMX, seamY: SEAMY };
const ghHex = h => hex(String(h || "").replace(/^#/, ""));
const ghMix = (a, b, t) => [0, 1, 2].map(i => Math.round(a[i] + (b[i] - a[i]) * t));
/* a colour of the style's own, never one recolour() would take for the Hallway's and re-hue */
const ghSafe = c => { const v = [...c]; while (GROUPS.has((v[0] << 16) | (v[1] << 8) | v[2])) v[2] = v[2] > 0 ? v[2] - 1 : 1; return v; };
function ghStyleOf(map) {
    if (!map || (map.style !== "gamehall" && map.style !== "hallway2")) return null;
    const g = map.gh || {};
    const s = { wall: g.wall || "35574a", dado: g.dado || "4e321e", floor: g.floor || "c2ae86", rug: g.rug || "4e3020", thread: g.thread || "d8bc84" };
    if (map.style === "hallway2") s.h2 = true;
    return s;
}
function ghPalette(s) {
    const K = [0, 0, 0], W = ghHex(s.wall), D0 = ghHex(s.dado), F0 = ghHex(s.floor), R0 = ghHex(s.rug), WH = [255, 244, 220];
    const p = {
        wallR: [W, ghMix(W, WH, .1)], wallL: [ghMix(W, K, .2), ghMix(W, K, .12)],
        F: D0, D: ghMix(D0, K, .25), RL: ghMix(D0, WH, .3), lip: ghMix(D0, WH, .42), under: ghMix(D0, K, .45),
        floor: F0, grout: ghMix(F0, K, .1), floorShade: ghMix(F0, K, .2),
        rugFill: R0, rugWeave: ghMix(R0, WH, .07), rugBorder: ghMix(R0, K, .22), rugEdge: ghMix(R0, K, .45), thread: ghHex(s.thread),
        gilt: hex("d8a648")
    };
    for (const k of Object.keys(p)) p[k] = Array.isArray(p[k][0]) ? p[k].map(ghSafe) : ghSafe(p[k]);
    return p;
}
/* one wall piece made over: column by column, the rows above its wallpaper are the cap, the wallpaper's rows the paint, and below it the
   rail, the black line under the rail, the dado down to the black line at the floor, and what the floor hides */
/* the dado below the rail, z rows up from the black line at the floor, top its highest row (13 Nov 2026, his: "a bit more depth for the wooden
   effect at the bottom", the Hallway's own wainscot as the model): ribs four columns wide like the Hallway's, each a dark groove, a lit edge
   on the side the light comes from, a face and a shaded edge; a soft shadow under the rail; and a taller skirting whose moulded cap stands
   out from the ribs: a dark joint, its lit top, its rounded front, the shadow it throws, then the board, darkest at the floor */
function ghDado(pal, x, z, top) {
    const T = pal.dado || (pal.dado = (() => { const K = [0, 0, 0], m = (a, b, t) => ghSafe(ghMix(a, b, t)); return {
        rail0: m(pal.D, K, .5), rail1: m(pal.D, K, .25),
        groove: m(pal.D, K, .3), edge: m(pal.F, pal.RL, .5), face: pal.F, side: m(pal.F, pal.D, .55),
        joint: m(pal.D, K, .45), capTop: pal.lip, capFront: pal.RL, capShadow: m(pal.D, K, .2),
        boardTop: m(pal.F, pal.RL, .25), board: pal.F, boardLow: m(pal.F, pal.D, .5), floorLine: m(pal.D, K, .35)
    }; })());
    if (z >= top) return T.rail0;                                     // the shadow right under the rail
    if (z === 0) return T.floorLine;
    if (z <= 2) return T.boardLow;
    if (z === 3) return T.board;
    if (z === 4) return T.boardTop;
    if (z === 5) return T.capShadow;
    if (z === 6) return T.capFront;
    if (z === 7) return T.capTop;
    if (z === 8) return T.joint;
    const k = x & 3, rib = k === 0 ? T.groove : k === 1 ? T.edge : k === 2 ? T.face : T.side;
    return z === top - 1 ? (k === 0 ? T.rail0 : T.rail1) : rib;      // the rail's shadow fading onto the ribs' tops
}
function ghWall(im, right, pal) {
    const o = { w: im.w, h: im.h, rgba: Buffer.from(im.rgba) }, paint = right ? pal.wallR : pal.wallL;
    const at = (x, r) => { const q = (r * im.w + x) * 4; return im.rgba[q + 3] < 128 ? null : (im.rgba[q] << 16) | (im.rgba[q + 1] << 8) | im.rgba[q + 2]; };
    const put = (x, r, c) => { const q = (r * o.w + x) * 4; o.rgba[q] = c[0]; o.rgba[q + 1] = c[1]; o.rgba[q + 2] = c[2]; };
    const isPaper = c => { const g = GROUPS.get(c); return g === "paperA" || g === "paperB"; };
    for (let x = 0; x < im.w; x++) {
        let p0 = -1, p1 = -1;
        for (let r = 0; r < im.h; r++) { const c = at(x, r); if (c !== null && isPaper(c)) { if (p0 < 0) p0 = r; p1 = r; } }
        const blacks = []; if (p1 >= 0) for (let r = p1 + 1; r < im.h; r++) if (at(x, r) === 0) blacks.push(r);
        const b1 = blacks[0] === undefined ? 1e9 : blacks[0], b2 = blacks[1] === undefined ? 1e9 : blacks[1];
        for (let r = 0; r < im.h; r++) {
            const c = at(x, r); if (c === null || c === 0) continue;
            const L = ((c >> 16) * .3 + ((c >> 8) & 255) * .59 + (c & 255) * .11);
            if (p0 < 0 || r < p0) { put(x, r, L > 150 ? pal.lip : L > 95 ? pal.RL : L > 60 ? pal.F : pal.D); continue; }          // the cap, and end posts
            if (r <= p1) { const lit = right ? ((x + 2 * r) & 3) === 3 : ((x * 3 + r * 2) & 3) === 0; put(x, r, paint[lit ? 1 : 0]); continue; }
            if (r < b1) { put(x, r, r === p1 + 1 ? pal.lip : pal.RL); continue; }                                                   // the rail
            if (r < b2) { put(x, r, ghDado(pal, x, b2 - 1 - r, b2 - 1 - b1 - 1)); continue; }                                       // the dado
            put(x, r, pal.under);                                                                                                     // what the floor covers
        }
    }
    return o;
}
const ghMemo = new Map();
function ghPieces(s) {
    const key = JSON.stringify(s); if (ghMemo.has(key)) return ghMemo.get(key);
    const pal = ghPalette(s), tallX = ghWall(HW_PIECES.tallX, true, pal), tallY = ghWall(HW_PIECES.tallY, false, pal);
    const out = { key: "gh:" + key, pal, tallX, tallY, seamX: seamless(tallX, true), seamY: seamless(tallY, false) };
    ghMemo.set(key, out); return out;
}
/* ---- the Hallway II look (28 Nov 2026, his: the Events Gallery as the client's second Hallway, "Hallway II") ----
   The client draws both Hallways from the same pieces; only the palette differs (the cast's CLUT 625 for the red Hallway, 676 for Hallway II).
   Our pieces are the red Hallway's, so each of its colours is put back to the palette-2 colour the client draws in its place. The tables were
   read off his screenshots of Hallway II in the client, piece laid over piece: every wall, half wall, pillar, ball post, sofa and chair piece
   lines up there pixel for pixel, and each colour went to one colour wherever it was seen. A few palette-1 colours stand for two client indices
   that palette 2 tells apart, so the tables are kept per part: the sofa's darkest red is not the rug's, and its side's dark wood not the wall's.
   Only the walls, the rugs and the lobby's sofas and chairs take it (his): the floor, its edges and steps stay the gallery's own. */
const H2_TABLES = {
    /* the walls: wallpaper (lit and shaded faces), its stripe edges, the rail, wainscot, cap and end posts; the entrance and tunnel pieces */
    wall: { "000000": "000000", "925030": "863500", "af6947": "a24800", "7d4122": "6e2e00", "712f16": "5b1e00", "5a1a06": "3d1400", "450e00": "2b0e00", "954935": "bd6800", "cb8444": "ea9725", "be5d44": "db7d00", "61664d": "a1732a", "38504f": "865925", "2b3e3d": "76491a", "666c51": "ae7f36", "b4743c": "f6a42e", "9b3b22": "ae6400", "a86121": "cd7b00", "4c4e41": "895d18", "2b3838": "6a4012", "1d2626": "593715", "722b19": "7d4e04" },
    /* the turned wood of the pillar, the ball post and the entrance's jambs */
    wood: { "4d2312": "301608", "c79556": "c3a257", "9d7146": "8c6e3f", "895e39": "745832", "61361f": "442814", "b1804a": "a68548", "754a2c": "5b4022", "ddaa63": "dac068", "f2be70": "dbd778" },
    /* the Hallway's sofa and chair: green cushions, orange-brown frame (made over onto the gallery's own sofa and chair by make-hallway2-art.js) */
    seat: { "000000": "000000", "730000": "00291a", "e8b964": "e8ca5f", "7e250a": "7e3407", "a0491e": "a0591a", "c36233": "c3732e", "d34013": "186b4b", "9d2400": "00482a", "330000": "330700", "5a1a06": "5a2403" },
    /* the carpet: green pile, the orange-gold border and its gold thread */
    rug: { "000000": "000000", "310000": "00130e", "510000": "001811", "730000": "001e15", "9d2500": "3e3600", "bc5200": "925000", "771b09": "002419", "ddaa63": "dac068", "f2be70": "dbd778" }
};
const h2Map = t => { const m = new Map(); for (const k in t) m.set(parseInt(k, 16), hex(t[k])); return m; };
const H2_WALL = h2Map({ ...H2_TABLES.wall, ...H2_TABLES.wood }), H2_RUG = h2Map(H2_TABLES.rug);
/* the Hallway's own sofa and chair in the gallery's Hallway II look: the whole piece, cushions and frame, in the client's Hallway II seat colours
   on every floor, never the floor's carpet (29 Nov 2026, his: the gallery's sofas must match the real Hallway II's, the same on every floor) */
const H2_SEAT = h2Map(H2_TABLES.seat), h2SeatTint = c => { const m = H2_SEAT.get((c[0] << 16) | (c[1] << 8) | c[2]); return m || null; };
/* a colour in Hallway II's palette, or itself if the table hasn't got it */
const h2c = (map, c) => { if (!c) return c; const m = map.get((c[0] << 16) | (c[1] << 8) | c[2]); return m || c; };
/* one piece in Hallway II's palette: every pixel put through the table (seamless's rows kept above the piece too) */
function h2Piece(im, map) {
    const o = { ...im, rgba: Buffer.from(im.rgba) };
    for (let i = 0; i < o.rgba.length; i += 4) { if (o.rgba[i + 3] < 128) continue; const m = map.get((o.rgba[i] << 16) | (o.rgba[i + 1] << 8) | o.rgba[i + 2]); if (m) { o.rgba[i] = m[0]; o.rgba[i + 1] = m[1]; o.rgba[i + 2] = m[2]; } }
    if (im.above) { o.above = {}; for (const k in im.above) o.above[k] = im.above[k].map(([r, R, G, B]) => { const m = map.get((R << 16) | (G << 8) | B); return m ? [r, m[0], m[1], m[2]] : [r, R, G, B]; }); }
    return o;
}
const h2Memo = new Map();
function h2Pieces(s) {
    const key = JSON.stringify(s); if (h2Memo.has(key)) return h2Memo.get(key);
    const pal = ghPalette(s), tallX = h2Piece(HW_PIECES.tallX, H2_WALL), tallY = h2Piece(HW_PIECES.tallY, H2_WALL);
    const out = { key: "h2:" + key, h2: true, pal, tallX, tallY, seamX: seamless(tallX, true), seamY: seamless(tallY, false), lowX: h2Piece(LOW_PIECES.x, H2_WALL), lowY: h2Piece(LOW_PIECES.y, H2_WALL) };
    h2Memo.set(key, out); return out;
}
/* ---- full-height dado (28 Nov 2026, his) ----
   A wall tile set to "Full dado" is the wall's own panelling all the way up. Each of the four wall pieces in use (the Hallway's, or the Game Hall's
   made from them, or any other style's) is made over column by column, from its own rows and nothing else: the cap stays as it is; the rail, with
   the black line under it, moves up to sit right under the cap; the rows under the rail (its shadow on the panelling) follow it; and the space the
   wallpaper left is filled with the panelling's own repeat, taken from just under that shadow. Everything from there down (the panelling, the
   skirting, the foot) is the piece's own rows where they always were, so the foot stands on the floor, and follows it down small steps, slopes and
   stairs, exactly as an ordinary wall's does. The column's structure is read from the Hallway piece it was made from (ref: the same rows in every
   style, the Game Hall's pieces being the Hallway's made over row by row): the cap runs down to its first black row (WALL_CAP rows, fewer in the
   slanted first columns of a wall's start), the rail ends at the first black
   row below the wallpaper (as railRow finds it) and goes up to the wallpaper (by GROUPS; at most 3 rows), so a style's own colours never matter.
   A column with no rail (an end post's face) is left as it is.
   keep[i]: how many rows under the cap are rail and its shadow (-1: the column is unchanged); r0[i]: the cap's first row (above the piece for a
   seamless piece's slanted columns); per[i]: the panelling's repeat. Used by dadoShortColumn for half walls and drop walls. */
function dadoPiece(im, ref) {
    if (!ref || ref.w !== im.w || ref.h !== im.h) ref = im;
    const o = { w: im.w, h: im.h, rgba: Buffer.from(im.rgba), above: im.above, keep: new Int16Array(im.w).fill(-1), r0: new Int16Array(im.w), cap: new Int16Array(im.w).fill(WALL_CAP), per: new Int16Array(im.w).fill(1), dado: true };
    const at = (x, r) => { if (r < 0 || r >= im.h) return -1; const q = (r * im.w + x) * 4; return im.rgba[q + 3] < 128 ? -1 : (im.rgba[q] << 16) | (im.rgba[q + 1] << 8) | im.rgba[q + 2]; };
    for (let x = 0; x < im.w; x++) {
        let r0 = firstRow(ref, x); if (r0 < 0) continue;
        const up = ref.above && ref.above[x]; if (up && up.length) r0 = Math.min(r0, ...up.map(q => q[0]));
        const refAt = r => { if (r < 0 || r >= ref.h) return -1; const q = (r * ref.w + x) * 4; return ref.rgba[q + 3] < 128 ? -1 : (ref.rgba[q] << 16) | (ref.rgba[q + 1] << 8) | ref.rgba[q + 2]; };
        const paper = r => { const g = GROUPS.get(refAt(r)); return g === "paperA" || g === "paperB"; };
        let capEnd = -1; for (let r = Math.max(0, r0 + 1); r < Math.min(ref.h, r0 + WALL_CAP + 2); r++) if (refAt(r) === 0) { capEnd = r; break; }
        if (capEnd < 0) continue;
        let b1 = -1; for (let r = capEnd + 8; r < ref.h; r++) if (refAt(r) === 0) { b1 = r; break; }
        if (b1 < 0) continue;
        let railTop = b1; while (railTop > b1 - 3 && refAt(railTop - 1) > 0 && !paper(railTop - 1)) railTop--;
        const RAIL = b1 - railTop + 1, paperTop = capEnd + 1, paperLen = railTop - paperTop; if (paperLen <= 0) continue;
        /* the rail's shadow: rows under the black line unlike the panelling a few rows further down */
        const body = at(x, b1 + 8); let keepTop = 0; while (keepTop < 4 && at(x, b1 + 1 + keepTop) !== body) keepTop++;
        const s0 = b1 + 1 + keepTop;
        /* the panelling's own repeat down the column: the shortest that holds for a dozen rows */
        let P = 4; for (let p = 1; p <= 8; p++) { let ok = true; for (let k = 0; k < 12 && ok; k++) if (at(x, s0 + k) !== at(x, s0 + k + p)) ok = false; if (ok) { P = p; break; } }
        const copy = (dst, src) => { if (dst < 0 || dst >= im.h || src < 0 || src >= im.h) return; im.rgba.copy(o.rgba, (dst * im.w + x) * 4, (src * im.w + x) * 4, (src * im.w + x + 1) * 4); };
        for (let r = Math.max(0, paperTop); r < s0; r++) {
            const k = r - paperTop;
            copy(r, k < RAIL + keepTop ? railTop + k : s0 + (((r - s0) % P) + P) % P);
        }
        o.keep[x] = RAIL + keepTop; o.cap[x] = capEnd + 1 - r0; o.r0[x] = r0; o.per[x] = P;
    }
    return o;
}
const dadoMemo = new Map();
/* the dado pieces for the style in use */
function dadoPieces() {
    const key = STYLE + "|" + TALLX.h; if (dadoMemo.has(key)) return dadoMemo.get(key);
    const out = { tallX: dadoPiece(TALLX, HW_PIECES.tallX), tallY: dadoPiece(TALLY, HW_PIECES.tallY), seamX: dadoPiece(SEAMX, HW_PIECES.seamX), seamY: dadoPiece(SEAMY, HW_PIECES.seamY) };
    dadoMemo.set(key, out); return out;
}
/* the piece's dado twin, for one of the four pieces in use (anything else is returned as it is) */
const dadoOf = im => { const D = dadoPieces(); return im === TALLX ? D.tallX : im === TALLY ? D.tallY : im === SEAMX ? D.seamX : im === SEAMY ? D.seamY : im; };
/* One column of a low dado wall (a half wall, or a drop's wall): its total height is H rows above the floor at fy, cap and all. The cap is the
   piece's own, the rail and its shadow under it, and from the floor up the piece's own rows as they stand over the floor (floorRow: the piece's
   row at the floor), so the skirting and foot are the full wall's. capped false: no cap (the floor above's moulding is drawn there instead,
   edge rows of it), so the rail sits under that. */
function dadoShortColumn(b, D, i, floorRow, sx, fy, H, edge) {
    const keep = D.keep[i], r0 = keep < 0 ? firstRow(D, i) : D.r0[i]; if (r0 < 0 && keep < 0) return;
    const cap = D.cap[i], capRows = edge === undefined ? cap : 0, topRows = keep < 0 ? capRows : capRows + keep;
    const px = r => { if (r < 0) { const up = D.above && D.above[i], q = up && up.find(e => e[0] === r); return q ? [q[1], q[2], q[3]] : null; } if (r >= D.h) return null; const q = (r * D.w + i) * 4; return D.rgba[q + 3] < 128 ? null : [D.rgba[q], D.rgba[q + 1], D.rgba[q + 2]]; };
    for (let k = 0; k < H; k++) {
        const fromTop = H - 1 - k;
        let c;
        if (edge !== undefined && fromTop < edge) c = FLOOR_EDGE[fromTop];
        else {
            const f = fromTop - (edge === undefined ? 0 : edge);
            c = f < topRows ? px(r0 + (edge === undefined ? 0 : cap) + f) : px(floorRow - k);
        }
        if (c) b.set(sx, fy - k, c);
    }
}
/* the style for one build: the Hallway's pieces, or the Game Hall's made from them, or Hallway II's */
/* Each look's colours make their own wall pieces, and the portal, tunnel, theatre, rail and dado art kept by STYLE: a drawing thread that
   draws while he drags the Game Hall's colour picker kept every colour's set, about 4 MB a colour (29 Nov scan, renderer). Only the last
   few looks are kept now; the Hallway's own ("") is never let go */
const STYLES_KEPT = 6, stylesUsed = [];
function forgetStyles(key) {
    const at = stylesUsed.indexOf(key); if (at >= 0) stylesUsed.splice(at, 1); stylesUsed.push(key);
    while (stylesUsed.length > STYLES_KEPT) {
        const old = stylesUsed.shift(), json = old.slice(3);
        (old.startsWith("h2:") ? h2Memo : ghMemo).delete(json);
        for (const m of [portalMemo, tunnelMemo, theatreMemo, railMemo, dadoMemo]) for (const k of [...m.keys()]) if (k.startsWith(old)) m.delete(k);
    }
}
function useStyle(map) {
    const s = ghStyleOf(map), P = s ? (s.h2 ? h2Pieces(s) : ghPieces(s)) : HW_PIECES;
    GHP = s ? P : null; STYLE = s ? P.key : "";
    if (STYLE) forgetStyles(STYLE);
    TALLX = P.tallX; TALLY = P.tallY; SEAMX = P.seamX; SEAMY = P.seamY;
    LOWX = P.lowX || LOW_PIECES.x; LOWY = P.lowY || LOW_PIECES.y;
}
/* The floor (14 Nov 2026, his, from mock-up sheets 25-26, his pick B): small dark oak bricks in herringbone, so the zig-zag rows run across the
   screen. Bricks are a quarter tile wide and half a tile long, along the room's own axes: in cells a quarter tile square, r = (i + j) mod 4
   says which half of which brick a cell is (0, 1 the halves of one along x; 3, 2 of one along y). Each brick takes its own shade a little
   either side of the base (he found bigger differences busy), the joints a soft darker line, and a soft shadow where the floor meets a wall.
   Small steps and the edges of raised floor are this wood too (ghWood, ghStepTones, ghEdgeColumn). */
const GH_WOOD = ["24160a", "4e321a", "5c3c20", "6a4628", "7c5632"].map(h => ghSafe(hex(h))), GH_BRICK = 4, GH_SHADE = .25;
const ghTone = t => { t = Math.max(0, Math.min(4, t)); const lo = Math.floor(t), hi = Math.min(4, lo + 1); return ghSafe(ghMix(GH_WOOD[lo], GH_WOOD[hi], t - lo)); };
const ghHash = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const GH_JOINT = ghTone(1.6);
/* the wood at a point of the floor, in sixteenths of a tile from the map's origin */
function ghWood(U, V, near) {
    const w = GH_BRICK, i = Math.floor(U / w), j = Math.floor(V / w), fx = U - i * w, fy = V - j * w, r = (((i + j) % 4) + 4) % 4;
    if ((fx < 1 && r !== 1) || (fy < 1 && r !== 3)) return GH_JOINT;
    const alongX = r < 2, bi = alongX ? (r === 0 ? i : i - 1) : i, bj = alongX ? j : (r === 3 ? j : j - 1);
    return ghTone(2 + (ghHash(bi * 7 + 3, bj * 13 + 1) * 2 - 1) * GH_SHADE * 2 - (near ? .8 : 0));
}
function ghStoneAt(X, Y, dx, dy, hasTile) {
    const u = (dx + 2 * dy) / 2, v = (2 * dy - dx) / 2;
    /* where it meets a wall: a crisp dark joint, then the bricks' lit edge, as the Hallway's parquet meets its walls; the soft shadow it had there
       ran into the wall's dark plinth, so the foot of every wall read as a dark smear (29 Nov 2026, his: "every floor edge by the walls looks strange") */
    const back = hasTile && !hasTile(X, Y - 1), side = hasTile && !hasTile(X - 1, Y), d = Math.min(back ? v : 99, side ? u : 99);
    if (d < 1) return GH_JOINT;
    if (d < 2) return GH_WOOD[4];
    return ghWood(16 * X + u, 16 * Y + v, false);
}
/* small steps in the same wood: their tread grain is the floor's, the lit edge, the shade and the dark line its tones */
const ghGrain = (x, y) => ghWood(x * 16, y * 16, false);
const ghStepTones = k => k >= 1 ? GH_WOOD[4] : k >= .5 ? GH_WOOD[2] : k >= .4 ? GH_WOOD[1] : GH_JOINT;
/* the edge of a floor raised a little (no taller than a step-up of 24): the bricks' own thickness, not a wall. A lit lip on top, end grain
   down to a dark line at the lower floor (14 Nov 2026, his: "Raising floors reveals a brown edge, which doesn't match the floor") */
/* its blocks of light and dark are 8 px wide, counted from the map (GH_OX: the build's buffer x of the map's x 0), not the buffer, so a
   whole-map build and tiles on any grid agree; the + 8 keeps them where the published 512 px squares have always had them (15 Nov 2026 scan) */
let GH_OX = 0;
function ghEdgeColumn(b, sx, fy, H) {
    const lit = ((sx - GH_OX + 8) >> 3) & 1;
    for (let k = 0; k < H; k++) { const fromTop = H - 1 - k; b.set(sx, fy - k, fromTop === 0 ? GH_WOOD[4] : k === 0 ? GH_JOINT : fromTop === 1 ? GH_WOOD[3] : lit ? GH_WOOD[2] : GH_WOOD[1]); }
}
const GH_EDGE_MAX = 24;
/* a rug, by its distance in from its edge: a dark edge, the border, one cream thread, the border, then the pile woven in pairs of pixels */
function ghRugPx(r, X, Y, dx, dy) {
    const pal = GHP.pal;
    if (r < 1.2) return pal.rugEdge; if (r < 2.2) return pal.rugBorder; if (r < 3.2) return pal.thread; if (r < 4.6) return pal.rugBorder;
    const sx = (X - Y) * 16 + dx, sy = (X + Y) * 8 + dy;
    return (((sx >> 1) + sy) & 1) ? pal.rugWeave : pal.rugFill;
}
/* (The gallery's own walnut-doorway tunnel was dropped 14 Nov 2026 for the original tunnel, his call: the gallery's wall and dado run round it.) */

/* The lift. Every part of the surround is a box standing out from the wall, drawn with its
   front, its side and its top, and black round every shape, so it sits in the hall as solidly
   as the client's own furniture. Open, the opening looks into a lit iso cabin. */
/* His corrections to the lift (14 Nov 2026, art/lift/lift-closed-x.png, edited from my export of the closed lift with the map point (0,0)
   at pixel (25,116); the left wall's is that one mirrored). Worked out once against the code's own drawing of it shut: the pixels he took away
   are never drawn (the wall behind shows), the ones he changed or added are drawn in his colours last, whatever state the doors are in,
   since all of them are on the surround and the call plate. The server's door frames and the Warren's renderer draw through here too. */
const LIFT_AT = [25, 116];
let liftEdit;
function liftEditOf() {
    if (liftEdit !== undefined) return liftEdit; liftEdit = null;
    let his; try { his = H_readPng(require("path").join(__dirname, "../art/lift/lift-closed-x.png")); } catch (e) { return null; }
    const draw = bg => { const b = new Buf(400, 400, bg), ox = 200, oy = 260, w = { b, ox, oy, z: 0, S: (x, y) => [ox + (x - y) * 16, oy + (x + y) * 8], lamps: [], plates: null }; liftBody(w, 0, 0, {}); return b; };
    const A = draw("ff00ff"), B = draw("00ffff"), skip = new Set(), put = [];
    const mine = (X, Y) => { const p = (Y * 400 + X) * 4; return A.d[p] === B.d[p] && A.d[p + 1] === B.d[p + 1] && A.d[p + 2] === B.d[p + 2] ? [A.d[p], A.d[p + 1], A.d[p + 2]] : null; };
    for (let j = 0; j < his.h; j++) for (let i = 0; i < his.w; i++) {
        const dx = i - LIFT_AT[0], dy = j - LIFT_AT[1], X = 200 + dx, Y = 260 + dy, was = X >= 0 && Y >= 0 && X < 400 && Y < 400 ? mine(X, Y) : null, q = (j * his.w + i) * 4, now = his.rgba[q + 3] >= 128 ? [his.rgba[q], his.rgba[q + 1], his.rgba[q + 2]] : null;
        if (was && !now) skip.add(dx + "," + dy);
        else if (now && (!was || was[0] !== now[0] || was[1] !== now[1] || was[2] !== now[2])) { skip.add(dx + "," + dy); put.push([dx, dy, now]); }
    }
    /* then drawn through the same filter lift() uses, and whatever still differs from his picture (pixels that only got their colour from a
       half-pixel write the filter now drops) is put right too, until they match exactly */
    const E = { skip, put };
    for (let pass = 0; pass < 10; pass++) {
        const draw2 = bg => { const b = new Buf(400, 400, bg), ox = 200, oy = 260, w = { b, ox, oy, z: 0, S: (x, y) => [ox + (x - y) * 16, oy + (x + y) * 8], lamps: [], plates: null }; liftFiltered(w, 0, 0, {}, E); return b; };
        const A2 = draw2("ff00ff"), B2 = draw2("00ffff"); let n = 0;
        for (let j = 0; j < his.h; j++) for (let i = 0; i < his.w; i++) {
            const dx = i - LIFT_AT[0], dy = j - LIFT_AT[1], X = 200 + dx, Y = 200 + 60 + dy, p = (Y * 400 + X) * 4, q = (j * his.w + i) * 4;
            const got = A2.d[p] === B2.d[p] && A2.d[p + 1] === B2.d[p + 1] && A2.d[p + 2] === B2.d[p + 2] ? [A2.d[p], A2.d[p + 1], A2.d[p + 2]] : null, now = his.rgba[q + 3] >= 128 ? [his.rgba[q], his.rgba[q + 1], his.rgba[q + 2]] : null;
            if (!now && got) { skip.add(dx + "," + dy); n++; }
            else if (now && (!got || got[0] !== now[0] || got[1] !== now[1] || got[2] !== now[2])) { skip.add(dx + "," + dy); put.push([dx, dy, now]); n++; }
        }
        if (!n) break;
    }
    return (liftEdit = E);
}
function lift(w, x, y, o) {
    o = o || {};
    if (o.left) return liftBody(w, x, y, o);
    const E = liftEditOf(); if (!E) return liftBody(w, x, y, o);
    liftFiltered(w, x, y, o, E);
}
/* the lift drawn with his edits: his removed and changed pixels held back from the code's drawing, then his own colours laid last */
function liftFiltered(w, x, y, o, E) {
    const O = w.S(x, y), key = (X, Y) => (X - O[0]) + "," + (Y - O[1]), b0 = w.b, wm = Object.create(w);
    /* a side face is laid at half pixels (put(u1, h, t + .5)), which Buf.set splits across the pixel and the one to its right: such a write is
       dropped if either of those is one he changed, or its colour bled back into his cleaned edges (14 Nov 2026, his: "random green pixels") */
    wm.b = Object.create(b0); wm.b.set = function (X, Y, c) { if (Number.isInteger(X) ? E.skip.has(key(X, Y)) : E.skip.has(key(Math.floor(X), Y)) || E.skip.has(key(Math.ceil(X), Y))) return; b0.set(X, Y, c); };
    if (w.plates) wm.plates = { push: (X, Y, c, line) => { if (!E.skip.has(key(X, Y))) w.plates.push(X, Y, c, line); } };
    liftBody(wm, x, y, o);
    const line = o.line === undefined ? y : o.line;
    /* the call plate's pixels go on again once every wall is in, as liftBody's own do */
    for (const [dx, dy, c] of E.put) { const X = O[0] + dx, Y = O[1] + dy; b0.set(X, Y, c); if (w.plates && dx >= 58) w.plates.push(X, Y, (c[0] << 16) | (c[1] << 8) | c[2], line); }
}
function liftBody(w, x, y, o) {
    o = o || {};
    /* On a left wall (13 Nov 2026, his: "Lifts can't be placed on all walls"): the back wall's lift mirrored. A map point (X, Y) mirrors to
       (Y, X), which on screen is x mirrored about the map's origin, so it is drawn as the lift at (y, x) with every pixel's x mirrored: x is
       the wall's line here, y the first tile along it. Its light and its call plate's pixels are mirrored the same way */
    if (o.left) {
        const b0 = w.b, M = X => 2 * w.ox - X, wm = Object.create(w);
        /* a side face's half-pixel x (put(u1, h, t + .5)) lands, by Buf.set's index sums, as the blue and alpha of one pixel and the red of
           the next to the right; mirrored, those two pixels swap sides, so it's laid channel by channel or the posts' edges came out purple */
        wm.b = { set: (X, Y, c) => { const m = M(X); if (Number.isInteger(m)) return b0.set(m, Y, c); if (m !== Math.floor(m) + .5 || Y < 0 || Y >= b0.h || !b0.d) return;
            const j = m + .5; if (j >= 0 && j < b0.w) { const q = b0.get(j, Y); b0.set(j, Y, [q[0], q[1], c[0]]); b0.d[(Y * b0.w + j) * 4 + 3] = c[1]; } if (j >= 1 && j <= b0.w) { const q = b0.get(j - 1, Y); b0.set(j - 1, Y, [c[2], q[1], q[2]]); } } };
        wm.lamps = { push: q => w.lamps.push({ ...q, tx: q.ty, ty: q.tx, x: M(q.x) }) };
        wm.plates = w.plates ? { push: (X, Y, c, line) => w.plates.push(M(X), Y, c, "y" + line) } : null;
        return lift(wm, y, x, { ...o, left: false });
    }
    const b = w.b, DW = 48, DH = 76, cab = 3;
    const O = w.S(x, y);
    /* a point: u along the wall, h up it, v out from it toward you */
    const pt = (u, h, v) => [O[0] + u - v, O[1] + Math.floor(u / 2) + Math.floor(v / 2) - h];
    const put = (u, h, v, c) => { const q = pt(u, h, v); b.set(q[0], q[1], c); };
    /* a solid box: from u0..u1, h0..h1, standing v out. fn colours the front. */
    const box = (u0, u1, h0, h1, v, fn, sideC, topC) => {
        /* right side, then top, then front; the black goes on last */
        for (let t = 0; t <= v; t++) for (let h = h0; h <= h1; h++) { const c = (t === v || h === h0 || h === h1) ? C.k : (sideC || C.d1); put(u1, h, t, c); put(u1, h, t + .5, c); }
        for (let t = 0; t <= v; t++) for (let u = u0; u <= u1; u++) { const c = (u === u0 || u === u1 || t === 0) ? C.k : (topC || C.d6); const q = pt(u, h1, t); b.set(q[0], q[1], c); b.set(q[0] - 1, q[1], c); }
        for (let u = u0; u <= u1; u++) for (let h = h0; h <= h1; h++) {
            let c = (u === u0 || u === u1 || h === h0 || h === h1) ? C.k : fn(u, h);
            if (c) put(u, h, v, c);
        }
    };
    /* the opening's mask, so the cabin can only be seen through it */
    const mask = new Set();
    for (let u = 0; u < DW; u++) for (let h = 0; h < DH; h++) { const q = pt(u, h, 0); mask.add(q[0] + "," + q[1]); }
    const inMask = (X, Y, c) => { if (mask.has(X + "," + Y)) b.set(X, Y, c); };

    if (o.open || o.slide > 0) {
        const back = w.S(x, y - cab), left = w.S(x, y);
        const wood = [hex("6a3b1f"), hex("8a5230"), hex("9c6038"), hex("b87a4a")];
        const lp = w.S(x + 1.5, y + .5); w.lamps.push({ free: true, tx: x + 1.5, ty: y + .5, lz: w.z, x: lp[0], y: lp[1] - 40 });
        /* back wall with panels, a mirror and a handrail */
        for (let u = -40; u < DW + 90; u++) for (let h = 0; h < DH + 40; h++) {
            const X = back[0] + u, Y = back[1] + Math.floor(u / 2) - h;
            let c = wood[1 + ((u >> 3) & 1)];
            if (((u % 16) + 16) % 16 === 0) c = wood[0];
            if (h === 34 || h === 35) c = C.b4; else if (h === 33 || h === 36) c = C.k;
            if (h > 40 && h < 72 && u >= 8 && u < 36) { c = ((u + h) % 9 < 2) ? hex("dfe8e4") : hex("9fb0ac"); if (u === 8 || u === 35 || h === 41 || h === 71) c = C.b2; if (u === 7 || u === 36 || h === 40 || h === 72) c = C.k; }
            if (h === 0) c = C.k;
            inMask(X, Y, c);
        }
        /* side wall with the button panel */
        for (let u = 0; u <= cab * 16; u++) for (let h = 0; h < DH + 40; h++) {
            const X = left[0] + u, Y = left[1] - Math.floor(u / 2) - h;
            let c = wood[(u % 16 < 2) ? 0 : 3];
            if (h === 34 || h === 35) c = C.b4; else if (h === 33 || h === 36) c = C.k;
            if (h >= 44 && h <= 62 && u >= 18 && u <= 28) { c = C.b2; if (u === 18 || u === 28 || h === 44 || h === 62) c = C.k; else if ((u + h) % 4 === 0) c = hex("fff4cf"); }
            if (h === 0) c = C.k;
            inMask(X, Y, c);
        }
        /* inlaid floor */
        for (let a = 0; a < 96; a++) for (let v = 0; v <= cab * 16; v++) {
            const X = back[0] + a - v, Y = back[1] + Math.floor(a / 2) + Math.floor(v / 2);
            let c = ((a >> 3) + (v >> 3)) % 2 ? hex("6b4a30") : hex("8a6642");
            if (v < 2) c = C.k; else if (v < 4) c = C.b2;
            inMask(X, Y, c); inMask(X - 1, Y, c);
        }
        /* the lit panel above, seen from below the head */
        for (let u = 0; u < DW; u++) for (let h = DH - 7; h < DH; h++) { const q = pt(u, h, 0); b.set(q[0], q[1], h === DH - 7 ? C.k : hex("fff0c8")); }
    }
    if (!o.open) {
        /* two doors, set back in the opening, with a black seam and an outline. Opening, each slides away into its own side. */
        const slid = Math.round((o.slide || 0) * DW / 2);
        for (let u = 0; u < DW; u++) for (let h = 0; h < DH; h++) {
            const leaf = u < DW / 2 ? 0 : 1, W = DW / 2, lu = leaf ? u - DW / 2 - slid : u + slid;
            if (lu < 0 || lu >= W) continue;
            let c = C.d3;
            if (lu === 1) c = C.d5; else if (lu === W - 2) c = C.d1;
            const panel = (a, e) => h >= a && h < e && lu >= 4 && lu < W - 3;
            if (panel(38, 72) || panel(11, 32)) {
                const a = h >= 38 ? 38 : 11, e = h >= 38 ? 72 : 32;
                if (lu === 4 || h === e - 1) c = C.d0; else if (lu === W - 4 || h === a) c = C.d5; else if (lu === 5 || h === e - 2) c = C.d1; else c = (lu + (h >> 1)) % 6 === 0 ? C.d3 : C.d4;
            }
            /* a small glazed port with a brass rim and a black line */
            if (h >= 52 && h <= 67 && lu >= 7 && lu <= W - 7) {
                const edge = h === 52 || h === 67 || lu === 7 || lu === W - 7, rim = h === 53 || h === 66 || lu === 8 || lu === W - 8;
                c = edge ? C.k : rim ? C.b3 : ((lu + h) % 6 === 0 ? hex("a8c4bc") : hex("3e524e"));
            }
            /* brass kick plate and pull */
            if (h >= 2 && h <= 7) c = h === 7 ? C.b4 : h === 2 ? C.b1 : C.b2;
            if (h === 8 || h === 1) c = C.k;
            if (h >= 26 && h <= 40) { const pu = leaf ? 2 : W - 3; if (lu === pu) c = C.b4; if (lu === pu + (leaf ? 1 : -1)) c = C.k; }
            if (h === 0 || h === DH - 1 || u === 0 || u === DW - 1 || lu === (leaf ? 0 : W - 1)) c = C.k;
            put(u, h, 0, c);
        }
    }
    /* a brass threshold let into the floor */
    for (let u = 0; u < DW; u++) for (let v = 0; v < 8; v++) { const c = v < 1 ? C.k : v < 3 ? C.b4 : v < 6 ? C.b2 : v < 7 ? C.b1 : C.k; const q = pt(u, 0, v); b.set(q[0], q[1], c); b.set(q[0] - 1, q[1], c); }

    /* side posts: reeded wood on a plinth, standing out 4 */
    const post = (u, h) => { const k = ((u % 3) + 3) % 3; if (h <= 11) return h === 11 ? C.d7 : h === 10 ? C.k : C.d2; return k === 0 ? C.d3 : k === 1 ? C.d5 : C.d4; };
    box(-10, -1, 0, DH + 2, 4, post, C.d1, C.d6);
    box(DW, DW + 9, 0, DH + 2, 4, post, C.d1, C.d6);
    /* the brass strip inside each post */
    for (let h = 1; h < DH + 2; h++) { put(-1, h, 4, C.b4); put(-2, h, 4, C.b2); put(DW, h, 4, C.b1); put(DW + 1, h, 4, C.b2); }
    /* the lintel over the opening */
    box(-10, DW + 9, DH + 2, DH + 13, 5, (u, h) => (h >= DH + 11) ? C.d6 : (h <= DH + 4) ? (h === DH + 3 ? C.b1 : C.b3) : ((u % 4) === 0 ? C.d3 : C.d4), C.d1, C.d7);
    /* a stepped cornice, each step wider and standing further out */
    box(-13, DW + 12, DH + 13, DH + 16, 7, () => C.d4, C.d2, C.d7);
    box(-15, DW + 14, DH + 16, DH + 19, 9, (u, h) => h === DH + 18 ? C.d6 : C.d5, C.d2, hex("e0a058"));
    /* the indicator: a square brass-framed panel with an ivory dial, on the cornice */
    const P0 = 7, P1 = DW - 8, H0 = DH + 19, H1 = DH + 40;
    box(P0, P1, H0, H1, 5, (u, h) => {
        const cx = (P0 + P1) / 2, du = u - cx, dv = h - (H0 + 4), r = Math.sqrt(du * du + dv * dv);
        if (u < P0 + 3 || u > P1 - 3 || h < H0 + 3 || h > H1 - 3) return (u === P0 + 1 || h === H1 - 1) ? C.b4 : (u === P1 - 1 || h === H0 + 1) ? C.b1 : C.b2;
        if (r > 12.5) return C.d1;
        if (r > 11.5) return C.k;
        if (dv < 0) return C.d1;
        if (r < 2) return C.k;
        /* the needle, and five tick marks round the arc */
        if (Math.abs(du - dv * .55) < .8 && r < 10) return C.k;
        const ang = Math.atan2(du, dv) / Math.PI * 4;
        if (r > 8.5 && Math.abs(ang - Math.round(ang)) < .14) return hex("6a5c3e");
        return hex("f0e6c4");
    }, C.d1, C.d6);
    /* a cap on the panel */
    box(P0 - 2, P1 + 2, H1, H1 + 2, 7, () => C.d5, C.d2, C.d7);
    /* the call plate on the wall to the right. It can fall on the next stretch of floor, whose wall is drawn after the lift and covered it
       (10 Nov scan, renderer 3: the F1 lift had no buttons), so its pixels are kept and laid again once every wall is in (w.plates) */
    const plateWas = b.set; if (w.plates) b.set = function (X, Y, c) { plateWas.call(this, X, Y, c); w.plates.push(X, Y, (c[0] << 16) | (c[1] << 8) | c[2], o.line === undefined ? y : o.line); };
    try { box(DW + 15, DW + 25, 34, 56, 1, (u, h) => {
        if (u === DW + 16 || h === 55) return C.b4; if (u === DW + 24 || h === 35) return C.b1;
        const cu = DW + 20;
        if (Math.abs(u - cu) <= 2 && h >= 47 && h <= 51) return (Math.abs(u - cu) === 2 || h === 47 || h === 51) ? C.k : hex("fff0c0");
        if (Math.abs(u - cu) <= 2 && h >= 39 && h <= 43) return (Math.abs(u - cu) === 2 || h === 39 || h === 43) ? C.k : C.b3;
        return C.b2;
    }, C.b1, C.b4); } finally { if (b.set !== plateWas) { if (Object.prototype.hasOwnProperty.call(b, "set") && plateWas === Buf.prototype.set) delete b.set; else b.set = plateWas; } }
}
function plan() {
    const L = (id, way, patches, extra) => ({ id, way, patches, ...(extra || {}) });
    const levels = [];
    /* the top floor: one way in */
    levels.push(L("F3", "mauve", [
        { x0: 116, x1: 128, y0: -34, y1: -26, z: 3 * Z1, d: [["x", 121]], l: [["x", 118.5], ["x", 125]], props: [["sofa", 124, -34]] },
        { x0: 92, x1: 116, y0: -44, y1: -26, z: 3 * Z1, d: [["y", -38], ["x", 95], ["x", 102], ["x", 110]], l: [["x", 93.5], ["x", 100], ["x", 108], ["x", 114.5]], props: [["plant", 113, -44], ["lamp", 95, -30]] }
    ], { name: "Floor 3", rugs: [{ x0: 94, x1: 114, y0: -42, y1: -38 }, { x0: 105, x1: 109, y0: -40, y1: -35 }] }));
    levels.push(L("F2", "sage", [
        { x0: 92, x1: 116, y0: -26, y1: -18, z: 2 * Z1, d: [["x", 94]], l: [["x", 98], ["x", 110]], props: [["lamp", 113, -21]] },
        { x0: 60, x1: 72, y0: -26, y1: -16, z: 2 * Z1, d: [["y", -20], ["x", 63]], l: [["x", 68]], props: [["shelf", 66, -26], ["plant", 70, -26]] },
        { x0: 72, x1: 92, y0: -26, y1: -10, z: 2 * Z1, d: [["x", 75], ["x", 85]], l: [["x", 73.5], ["x", 81], ["x", 89]] },
        { x0: 116, x1: 134, y0: -26, y1: -10, z: 2 * Z1, d: [["x", 118], ["x", 127]], l: [["x", 117], ["x", 124.5], ["x", 131]], tele: [132, -26] },
        { x0: 134, x1: 150, y0: -28, y1: -16, z: 2 * Z1, d: [["x", 139]], l: [["x", 136.5], ["x", 144]], props: [["sofa", 144, -28]] }
    ], { name: "Floor 2", rugs: [{ x0: 62, x1: 90, y0: -24, y1: -20 }, { x0: 94, x1: 148, y0: -24, y1: -20 }, { x0: 77, x1: 81, y0: -21, y1: -19 }, { x0: 121, x1: 125, y0: -21, y1: -19 }] }));
    levels.push(L("F1", "slate", [
        { x0: 26, x1: 50, y0: -18, y1: -6, z: Z1, d: [["y", -12], ["x", 29], ["x", 36], ["x", 43]], l: [["x", 27.5], ["x", 34], ["x", 41], ["x", 48]], props: [["plant", 47, -18]] },
        { x0: 92, x1: 116, y0: -18, y1: -8, z: Z1, d: [["x", 96], ["x", 103], ["x", 110]], l: [["x", 94.5], ["x", 101], ["x", 108], ["x", 114.5]] },
        { x0: 10, x1: 26, y0: -16, y1: 0, z: Z1, d: [["x", 13], ["x", 20]], l: [["x", 11.5], ["x", 18.5], ["x", 24]] },
        { x0: 50, x1: 72, y0: -16, y1: 0, z: Z1, d: [["x", 52], ["x", 66]], l: [["x", 56], ["x", 62], ["x", 70]], props: [["sofa", 58, -16]], tele: [70, -16] },
        { x0: 72, x1: 92, y0: -10, y1: 2, z: Z1, d: [["x", 87]], l: [["x", 74], ["x", 85], ["x", 90]] },
        { x0: 116, x1: 134, y0: -10, y1: 0, z: Z1, d: [], l: [["x", 117.5], ["x", 131]], props: [["plant", 132, -10]] },
        { x0: 134, x1: 160, y0: -16, y1: 2, z: Z1, d: [["x", 138], ["x", 146]], l: [["x", 136], ["x", 143], ["x", 151]], props: [["sofa", 152, -16]] }
    ], { name: "Floor 1", rugs: [{ x0: 12, x1: 48, y0: -14, y1: -10 }, { x0: 52, x1: 72, y0: -14, y1: -10 }, { x0: 94, x1: 114, y0: -16, y1: -12 }, { x0: 136, x1: 158, y0: -14, y1: -10 }, { x0: 15, x1: 19, y0: -11, y1: -9 }, { x0: 151, x1: 155, y0: -11, y1: -7 }, { x0: 118, x1: 132, y0: -8, y1: -4 }] }));

    /* Ground: the wall still jogs in and out, but toward you it opens into one huge lobby */
    const NEAR = 90;
    const pillars = []; for (let x = 8; x < 200; x += 16) for (let y = 16; y < 76; y += 16) pillars.push(["pillar", x, y]);
    const island = (x, y) => [["sofa", x, y], ["table", x + 1, y + 2], ["lamp", x - 2, y], ["plant", x + 4, y], ["chair", x + 3, y + 3]];
    levels.push(L("G", "oxblood", [
        { x0: 26, x1: 50, y0: -6, y1: NEAR, z: 0, d: [["y", -2], ["x", 30], ["x", 37], ["x", 44]], l: [["x", 28.5], ["x", 35], ["x", 42], ["x", 48]], props: [["sofa", 33, -6], ["table", 40, -5], ["lamp", 36, -4], ["plant", 27, -6], ...island(36, 28), ...island(36, 52)] },
        { x0: 92, x1: 116, y0: -8, y1: NEAR, z: 0, d: [["x", 95], ["x", 110]], l: [["x", 93.5], ["x", 98.5], ["x", 107], ["x", 113.5]], medal: [102, 14], props: [["statue", 103, -8], ["fountain", 98, 30], ["plant", 93, 40], ["lamp", 94, 8], ["lamp", 113, 8], ...island(104, 44)], tele: [109, -8] },
        { x0: 0, x1: 26, y0: 0, y1: NEAR, z: 0, d: [["y", 8], ["y", 15], ["y", 22], ["x", 23]], l: [["x", 0.5], ["x", 11], ["x", 21], ["y", 11], ["y", 18]], lift: 2, props: [["plant", 12, 0], ...island(10, 26), ...island(16, 50)] },
        { x0: 50, x1: 72, y0: 0, y1: NEAR, z: 0, d: [["x", 51]], l: [["x", 55], ["x", 70.5]], props: island(60, 18) },
        { x0: 72, x1: 92, y0: 2, y1: NEAR, z: 0, d: [["x", 75], ["x", 82], ["x", 88]], l: [["x", 74], ["x", 80.5], ["x", 86.5], ["x", 91]], props: island(80, 36) },
        { x0: 116, x1: 134, y0: 0, y1: NEAR, z: 0, d: [["x", 118], ["x", 125]], l: [["x", 117], ["x", 123.5], ["x", 131]], props: [["water", 131, 0], ...island(124, 24)] },
        { x0: 134, x1: 310, y0: 2, y1: NEAR, z: 0, d: [["x", 137], ["x", 144], ["x", 158]], l: [["x", 135.5], ["x", 142], ["x", 149], ["x", 156], ["x", 164]], tele: [165, 2], props: [["plant", 168, 2], ...island(148, 22), ...island(172, 36)] }
    ], { name: "Ground", pillars, rugs: [
        { x0: 15, x1: 19, y0: -1, y1: 8 }, { x0: 59, x1: 63, y0: -1, y1: 8 }, { x0: 151, x1: 155, y0: 1, y1: 10 }, { x0: 92, x1: 98, y0: -5, y1: -1 },
        { x0: 4, x1: 196, y0: 8, y1: 14 },
        { x0: 96, x1: 112, y0: 14, y1: 26 },
        { x0: 6, x1: 24, y0: 24, y1: 34 }, { x0: 32, x1: 50, y0: 26, y1: 36 }, { x0: 56, x1: 72, y0: 18, y1: 26 }, { x0: 76, x1: 90, y0: 34, y1: 44 },
        { x0: 100, x1: 116, y0: 42, y1: 52 }, { x0: 120, x1: 136, y0: 22, y1: 32 }, { x0: 144, x1: 160, y0: 20, y1: 30 }, { x0: 168, x1: 184, y0: 34, y1: 44 },
        { x0: 12, x1: 28, y0: 48, y1: 58 }, { x0: 32, x1: 48, y0: 50, y1: 60 }
    ] }));
    /* pillars are drawn with the first rectangle they stand on */
    const G = levels.find(l => l.id === "G");
    for (const p of G.pillars) { const P = G.patches.find(q => p[1] >= q.x0 && p[1] < q.x1); P.props.push(p); }

    /* closed floors above, following the real floors' edges exactly */
    const byId = id => levels.find(l => l.id === id);
    const real = { 0: byId("G"), 1: byId("F1"), 2: byId("F2"), 3: byId("F3") };
    const xs = new Set([-300, 310]);
    for (const k in real) for (const P of real[k].patches) { xs.add(P.x0); xs.add(P.x1); }
    const X = [...xs].sort((p, q) => p - q);
    const covering = (lv, a) => lv.patches.find(P => a >= P.x0 && a < P.x1);
    const merge = list => { const o = []; for (const P of list) { const l = o[o.length - 1]; if (l && l.x1 === P.x0 && l.y0 === P.y0 && l.y1 === P.y1 && l.z === P.z) l.x1 = P.x1; else o.push(P); } return o; };
    const ways = ["slate", "sage", "mauve", "teal", "clay", "ash", "ochre", "oxblood"];
    let backs = {};
    for (let i = 0; i < X.length - 1; i++) { const a = X[i], g = covering(real[0], a); backs[a] = g ? g.y0 : 0; }
    const out = [];
    for (let k = 1; k <= 6; k++) {
        const list = [], next = {};
        for (let i = 0; i < X.length - 1; i++) {
            const a = X[i], c = X[i + 1], r = real[k] && covering(real[k], a);
            if (r) { next[a] = r.y0; continue; }
            const y1 = backs[a], y0 = y1 - 12;
            /* left of the lobby's end wall, a closed floor runs on towards you above it */
            list.push({ x0: a, x1: c, y0, y1: (a < 0 && k === 1) ? NEAR : y1, z: k * Z1, blank: true });
            next[a] = y0;
        }
        const pats = merge(list);
        out.push({ k, lv: L("C" + k, ways[(k + 2) % 8], pats, { closed: true, dim: Math.max(.34, .6 - k * .04), rugs: pats.filter(P => P.y1 - P.y0 >= 8 && P.x1 - P.x0 >= 12).map(P => ({ x0: P.x0 + 2, x1: P.x1 - 2, y0: P.y0 + 2, y1: P.y0 + 6 })) }), real: real[k] });
        backs = next;
    }
    const seq = [];
    for (let i = out.length - 1; i >= 0; i--) { seq.push(out[i].lv); if (out[i].real) seq.push(out[i].real); }
    seq.push(real[0]);

    /* embedded stairs: each cuts a slot back into the terrace, and a matching hole in the floor above */
    const STAIRS = [
        { kind: "straight", low: "G", up: "F1", a: 14, b: 20, y: 0, z: 0, label: "Up to Floor 1", signX: 11 },
        { kind: "turn", low: "G", up: "F1", a: 58, b: 64, y: 0, z: 0, label: "Up to Floor 1" },
        { kind: "side", low: "G", up: "F1", a: -6, b: 0, x: 92, z: 0, label: "Up to Floor 1" },
        { kind: "straight", low: "G", up: "F1", a: 150, b: 156, y: 2, z: 0, label: "Up to Floor 1" },
        { kind: "straight", low: "F1", up: "F2", a: 76, b: 82, y: -10, z: Z1, label: "Up to Floor 2", signX: 72.5 },
        { kind: "straight", low: "F1", up: "F2", a: 120, b: 126, y: -10, z: Z1, label: "Up to Floor 2", signX: 123 + 8 },
        { kind: "turn", low: "F2", up: "F3", a: 104, b: 110, y: -26, z: 2 * Z1, label: "Up to Floor 3" }
    ];
    cutStairs(byId, STAIRS);
    return seq;
}

function cutStairs(byId, STAIRS) {
    const punch = (lv, r) => {
        const out2 = [];
        for (const P of lv.patches) {
            if (r.x1 <= P.x0 || r.x0 >= P.x1 || r.y1 <= P.y0 || r.y0 >= P.y1) { out2.push(P); continue; }
            const cut = (x0, x1, y0, y1) => { if (x1 > x0 && y1 > y0) { const c = { ...P, x0, x1, y0, y1 }; const inW = dd => dd[0] === "x" ? (y0 === P.y0 && dd[1] >= x0 && dd[1] < x1) : (x0 === P.x0 && dd[1] > y0 && dd[1] <= y1); if (P.d) c.d = P.d.filter(inW); if (P.l) c.l = P.l.filter(inW); if (P.props) c.props = P.props.filter(p => p[1] >= x0 && p[1] < x1 && p[2] >= y0 && p[2] < y1); if (P.tele) c.tele = (P.tele[0] >= x0 && P.tele[0] < x1 && P.tele[1] >= y0 && P.tele[1] < y1) ? P.tele : null; if (P.medal) c.medal = (P.medal[0] >= x0 && P.medal[0] < x1 && P.medal[1] >= y0 && P.medal[1] < y1) ? P.medal : null; out2.push(c); } };
            const mx0 = Math.max(r.x0, P.x0), mx1 = Math.min(r.x1, P.x1);
            cut(P.x0, mx0, P.y0, P.y1); cut(mx1, P.x1, P.y0, P.y1);
            cut(mx0, mx1, P.y0, Math.max(r.y0, P.y0)); cut(mx0, mx1, Math.min(r.y1, P.y1), P.y1);
        }
        lv.patches = out2;
        (lv.holes = lv.holes || []).push(r);
    };
    /* The carpet comes from the rugs you've laid: a rug that reaches the foot or the head of a flight runs
       up it, as wide as it is there. No rug at either end, and the stairs are bare polished wood. */
    const onRug = (lv, X, Y) => (lv.rugs || []).some(r => X >= r.x0 && X < r.x1 && Y >= r.y0 && Y < r.y1);
    const rugSpan = (c0, c1, hit) => { let lo = null, hi = null; for (let c = c0; c < c1; c++) if (hit(c)) { if (lo === null) lo = c; hi = c + 1; } return lo === null ? null : [lo, hi]; };
    const span = (c0, c1, hit) => { let lo = null, hi = null; for (let c = c0 + 1; c < c1 - 1; c++) if (hit(c)) { if (lo === null) lo = c; hi = c + 1; } return lo === null ? null : [lo, hi]; };
    for (const st of STAIRS) {
        const low = byId(st.low), up = byId(st.up), way = low.way;
        const known = low.rugs || up.rugs;
        if (st.kind === "straight") {
            punch(up, { x0: st.a, x1: st.b, y0: st.y - 10, y1: st.y });
            const carpet = !known ? [st.a + 1, st.b - 1] : span(st.a, st.b, x => onRug(low, x, st.y) || onRug(low, x, st.y - 1) || onRug(up, x, st.y - 11) || onRug(up, x, st.y - 10));
            low.patches.push({ x0: st.a, x1: st.b, y0: st.y - 10, y1: st.y, z: st.z, notch: true, upLv: up, sf: [{ axis: "y", c0: st.a, c1: st.b, dTop: st.y - 10, steps: 20, garland: !!st.garland, zB: st.z, carpet, way, topExtra: STAIR_TOP }] });
            /* st.noSign: his to switch off in the editor (14 Nov 2026) */
            if (!st.noSign) (low.stairSigns = low.stairSigns || []).push({ x: st.signX || st.a - 2, y: st.y, z: st.z, name: st.label, sign: st.sign, mid: (st.a + st.b) / 2 });
        } else if (st.kind === "turn") {
            punch(up, { x0: st.a, x1: st.b, y0: st.y - 10, y1: st.y });
            punch(up, { x0: st.a - 4, x1: st.a, y0: st.y - 10, y1: st.y - 6 });
            const Y = st.y, carpet = !known ? [st.a + 1, st.b - 1] : span(st.a, st.b, x => onRug(low, x, Y) || onRug(low, x, Y - 1) || onRug(up, x, Y - 11) || onRug(up, x, Y - 10)) || (span(Y - 10, Y - 6, y => onRug(up, st.a - 5, y)) && [st.a + 1, st.b - 1]);
            const rugged = !!carpet, head = rugSpan(Y - 10, Y - 6, y => onRug(up, st.a - 5, y)) || [Y - 9, Y - 7], turnRug = rugged ? rugField([{ x0: st.a, x1: carpet[1], y0: head[0], y1: head[1] }, { x0: st.a - 2, x1: st.a, y0: head[0], y1: head[1] }, { x0: carpet[0], x1: carpet[1], y0: head[1], y1: Y - 3 }]) : null;
            low.patches.push({ x0: st.a - 4, x1: st.a, y0: Y - 10, y1: Y - 6, z: st.z, notch: true, upLv: up, sf: [{ axis: "x", c0: Y - 10, c1: Y - 6, dTop: st.a - 4, steps: 8, garland: !!st.garland, zB: st.z + 96, carpet: rugged ? head : null, way, near: false, topExtra: STAIR_TOP, run: st.b - st.a }] });
            low.patches.push({ x0: st.a, x1: st.b, y0: Y - 10, y1: Y, z: st.z, notch: true, upLv: up, sf: [
                { landing: { x0: st.a, x1: st.b, y0: Y - 10, y1: Y - 6, z: st.z + 96, rug: turnRug } },
                { axis: "y", c0: st.a, c1: st.b, dTop: Y - 6, steps: 12, garland: !!st.garland, zB: st.z, carpet, way, landRun: 4 }
            ] });
            if (!st.noSign) (low.stairSigns = low.stairSigns || []).push({ x: st.b + 6, y: st.y, z: st.z, name: st.label, sign: st.sign, mid: (st.a + st.b) / 2 });
        } else if (st.kind === "sideturn") {
            /* the turning flight mirrored: up -x through a top-left wall to a landing, then -y into the floor above */
            punch(up, { x0: st.x - 10, x1: st.x, y0: st.a, y1: st.b });
            punch(up, { x0: st.x - 10, x1: st.x - 6, y0: st.a - 4, y1: st.a });
            const X = st.x, carpet = !known ? [st.a + 1, st.b - 1] : span(st.a, st.b, y => onRug(low, X, y) || onRug(low, X - 1, y) || onRug(up, X - 11, y) || onRug(up, X - 10, y)) || (span(X - 10, X - 6, x => onRug(up, x, st.a - 5)) && [st.a + 1, st.b - 1]);
            const rugged = !!carpet, head = rugSpan(X - 10, X - 6, x => onRug(up, x, st.a - 5)) || [X - 9, X - 7], turnRug = rugged ? rugField([{ x0: head[0], x1: head[1], y0: st.a, y1: carpet[1] }, { x0: head[0], x1: head[1], y0: st.a - 2, y1: st.a }, { x0: head[1], x1: X - 3, y0: carpet[0], y1: carpet[1] }]) : null;
            low.patches.push({ x0: X - 10, x1: X - 6, y0: st.a - 4, y1: st.a, z: st.z, notch: true, upLv: up, sf: [{ axis: "y", c0: X - 10, c1: X - 6, dTop: st.a - 4, steps: 8, garland: !!st.garland, zB: st.z + 96, carpet: rugged ? head : null, way, near: false, topExtra: STAIR_TOP, run: st.b - st.a }] });
            low.patches.push({ x0: X - 10, x1: X, y0: st.a, y1: st.b, z: st.z, notch: true, upLv: up, sf: [
                { landing: { x0: X - 10, x1: X - 6, y0: st.a, y1: st.b, z: st.z + 96, rug: turnRug, edgeX: true } },
                { axis: "x", c0: st.a, c1: st.b, dTop: X - 6, steps: 12, garland: !!st.garland, zB: st.z, carpet, way, landRun: 4 }
            ] });
        } else {
            punch(up, { x0: st.x - 10, x1: st.x, y0: st.a, y1: st.b });
            const carpet = !known ? [st.a + 1, st.b - 1] : span(st.a, st.b, y => onRug(low, st.x, y) || onRug(low, st.x - 1, y) || onRug(up, st.x - 11, y) || onRug(up, st.x - 10, y));
            low.patches.push({ x0: st.x - 10, x1: st.x, y0: st.a, y1: st.b, z: st.z, notch: true, upLv: up, sf: [{ axis: "x", c0: st.a, c1: st.b, dTop: st.x - 10, steps: 20, garland: !!st.garland, zB: st.z, carpet, way, topExtra: STAIR_TOP }] });
        }
    }
}

/* ---- from the editor's map file ----
   A map is levels of 2-tile cells (so floors always fall on whole parquet squares), plus what stands
   on them. Closed floors above the real ones are still worked out here, from the real floors' edges. */
function rectify(cells) {
    const rows = new Map();
    for (const c of cells) { const [cx, cy] = c.split(",").map(Number); if (!rows.has(cy)) rows.set(cy, []); rows.get(cy).push(cx); }
    const open = new Map(), out = [];
    for (const cy of [...rows.keys()].sort((a, b) => a - b)) {
        const xs = rows.get(cy).sort((a, b) => a - b), runs = [];
        for (const x of xs) { const l = runs[runs.length - 1]; if (l && l[1] === x) l[1] = x + 1; else runs.push([x, x + 1]); }
        const seen = new Set();
        for (const [a, b] of runs) {
            const key = a + "," + b, o = open.get(key);
            if (o && o.y1 === cy) { o.y1 = cy + 1; seen.add(key); }
            else { const r = { x0: a, x1: b, y0: cy, y1: cy + 1 }; out.push(r); open.set(key, r); seen.add(key); }
        }
    }
    return out.map(r => ({ x0: r.x0 * 2, x1: r.x1 * 2, y0: r.y0 * 2, y1: r.y1 * 2 }));
}
/* A floor can step up or down within itself, as the real hallways do: l.rise holds a cell's height in pixels, a whole number of
   steps, and the floor is cut into rectangles at each height. A floor with none comes out exactly as before. */
const OLD_HEIGHT = 32;
/* l.floorLift (8 Nov 2026, the owner's: "a secondary floor height tool that only raises the floor tiles, furniture on them, and doors, but
   doesn't effect the wall height"): more height for a cell's floor, what stands on it and its doors, while its walls stay where l.rise alone
   puts them. The raised floor covers their foot, so they stand that much shorter with their tops where they were. */
function patchesByHeight(l) {
    const hs = l.rise || Object.fromEntries(Object.entries(l.heights || {}).map(([k, v]) => [k, v * OLD_HEIGHT])), lift = l.floorLift || {}, groups = new Map();
    for (const c of l.cells) { const k = (hs[c] || 0) + "|" + (lift[c] || 0); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(c); }
    const out = [];
    for (const [k, cs] of [...groups.entries()].sort((a, c) => { const [r1, l1] = a[0].split("|").map(Number), [r2, l2] = c[0].split("|").map(Number); return (r1 + l1) - (r2 + l2); })) {
        const [r, lf] = k.split("|").map(Number); for (const q of rectify(cs)) out.push({ ...q, z: l.k * Z1 + r + lf, up: r + lf, floorLift: lf }); }      // not .lift: that names the lift standing on a patch
    return out;
}
/* a cell is "x,y" in whole numbers: anything else (a hand-edited or half-written map) made NaN-sized floors that stopped the whole build (29 Nov scan, renderer) */
const CELL_OK = /^-?\d+,-?\d+$/;
function fromMap(map, names) {
    const stepsOk = l => l.steps === undefined || (Array.isArray(l.steps) && l.steps.every(st => st && typeof st === "object"));
    const real = (Array.isArray(map.levels) ? map.levels : []).filter(l => l && typeof l === "object").map(l => Array.isArray(l.cells) && l.cells.every(c => CELL_OK.test(c)) && stepsOk(l) ? l
        : { ...l, cells: (Array.isArray(l.cells) ? l.cells : []).filter(c => CELL_OK.test(c)), steps: (Array.isArray(l.steps) ? l.steps : []).filter(st => st && typeof st === "object") }).sort((a, c) => a.k - c.k);
    const lvls = real.map(l => ({ id: l.id, name: l.name, way: l.colour ? "hex:" + l.colour : l.way, k: l.k, rugs: (l.rugs || []).filter(r => r.style !== "small").map(r => ({ ...r })), smalls: (l.rugs || []).filter(r => r.style === "small").map(r => ({ ...r })), arrows: (l.props || []).filter(p => p.k === "mark_arrow").map(p => ({ x: p.x - (p.x & 1), y: p.y - (p.y & 1), dir: (((p.rot || 0) % 4) + 4) % 4 })), medals: l.medals || [],
        patches: patchesByHeight(l).map(r => ({ ...r, l: [], props: [], teles: [], dn: [] })), src: l }));
    for (const l of lvls) l.below = lvls.find(q => q.k === l.k - 1) || null;
    const byId = id => lvls.find(l => l.id === id);
    const set = lv => { const c = new Set(lv.src.cells); return (X, Y) => c.has(Math.floor(X / 2) + "," + Math.floor(Y / 2)); };

    /* closed floors above, column by column */
    const top = Math.max(...real.map(l => l.k));
    const COLS = []; for (let x = -320; x < 340; x += 2) COLS.push(x);
    const colY = (lv) => { const m = new Map(); for (const c of lv.src.cells) { const [cx, cy] = c.split(",").map(Number); const x = cx * 2, y = cy * 2; if (!m.has(x) || y < m.get(x)) m.set(x, y); } return m; };
    const merge = list => { const o = []; for (const P of list.sort((a, c) => a.x0 - c.x0)) { const l = o[o.length - 1]; if (l && l.x1 === P.x0 && l.y0 === P.y0 && l.y1 === P.y1) l.x1 = P.x1; else o.push(P); } return o; };
    const ways = ["slate", "sage", "mauve", "teal", "clay", "ash", "ochre", "oxblood"];
    const ground = lvls.find(l => l.k === 0);
    const gc = ground ? colY(ground) : new Map();
    const gxs = [...gc.keys()]; const minG = gxs.length ? Math.min(...gxs) : 0, maxG = gxs.length ? Math.max(...gxs) : 0;
    let backs = new Map(); for (const x of COLS) backs.set(x, gc.has(x) ? gc.get(x) : (x < minG ? gc.get(minG) : gc.get(maxG)) || 0);
    const seq = []; const stack = [];
    for (let k = 1; k <= top + 4; k++) {
        const r = lvls.find(l => l.k === k), rc = r ? colY(r) : new Map(), list = [], next = new Map();
        for (const x of COLS) {
            if (rc.has(x)) { next.set(x, rc.get(x)); continue; }
            const y1 = backs.get(x), y0 = y1 - 12;
            list.push({ x0: x, x1: x + 2, y0, y1: (x < minG && k === 1) ? 90 : y1, z: k * Z1, blank: true });
            next.set(x, y0);
        }
        const pats = merge(list);
        stack.push({ closed: { id: "C" + k, way: ways[(k + 2) % 8], patches: pats, closed: true, dim: Math.max(.34, .6 - k * .04), rugs: pats.filter(P => P.y1 - P.y0 >= 8 && P.x1 - P.x0 >= 12).map(P => ({ x0: P.x0 + 2, x1: P.x1 - 2, y0: P.y0 + 2, y1: P.y0 + 6 })) }, real: r });
        backs = next;
    }
    /* The closed, unwalkable floors around the real ones are off for now: past the real floors it's black.
       Set map.closedFloors to true to bring them back. */
    for (let i = stack.length - 1; i >= 0; i--) { if (stack[i].real) seq.push(stack[i].real); if (map.closedFloors) seq.push(stack[i].closed); }
    if (ground) seq.push(ground);
    /* floors below Ground, top down like the rest */
    for (const l of lvls.filter(q => q.k < 0).sort((a, c) => c.k - a.k)) seq.push(l);

    /* stairs: each one cuts its slot and its hole */
    /* ...one with a missing or broken number is left out: a NaN-sized hole stopped the whole build (29 Nov scan, renderer) */
    const stairOk = st => !!st && Number.isFinite(st.a) && Number.isFinite(st.b) && (st.kind === "straight" || st.kind === "turn" ? Number.isFinite(st.y) : Number.isFinite(st.x));
    const stairs = (Array.isArray(map.stairs) ? map.stairs : []).filter(st => stairOk(st) && byId(st.low) && byId(st.up)).map(st => ({ ...st, z: byId(st.low).k * Z1, label: st.label || byId(st.up).name }));
    cutStairs(byId, stairs);
    for (const lv of lvls) for (const P of lv.patches) { P.l = []; P.props = []; P.teles = []; P.dn = []; P.wi = []; P.gar = []; }

    /* then everything that stands on or against the floors */
    let ni = 0; const report = { doors: 0, named: 0, lost: [] };
    const pinned = new Set(); for (const l of real) for (const d of (l.doors || [])) if (d.name && !d.spare) pinned.add(d.name);
    const nameList = (names || []).filter(n => !pinned.has(n));
    for (const lv of lvls) {
        const l = lv.src, real2 = lv.patches.filter(P => !P.notch);
        const at = (x, y) => real2.find(P => x >= P.x0 && x < P.x1 && y >= P.y0 && y < P.y1);
        const wells = lv.patches.filter(P => P.notch);
        const onWall = (axis, a, line) => axis === "x" ? real2.find(P => P.y0 === line && a >= P.x0 && a < P.x1) || wells.find(P => P.y0 === line && a >= P.x0 && a < P.x1) : real2.find(P => P.x0 === line && a > P.y0 && a <= P.y1) || wells.find(P => P.x0 === line && a > P.y0 && a <= P.y1);
        const onLanding = (x, y) => wells.find(P => (P.sf || []).some(f => f.landing && x >= f.landing.x0 && x < f.landing.x1 && y >= f.landing.y0 && y < f.landing.y1));
        const ds = [...(l.doors || [])].sort((p, q) => (p.axis === "y" ? 0 : 1) - (q.axis === "y" ? 0 : 1) || p.at - q.at);
        for (const d of ds) {
            /* a door can straddle two lengths of wall: it goes with the one drawn last, or that one paints over it */
            const P = (d.axis === "x"
                ? real2.filter(q => q.y0 === d.line && q.x0 < d.at + 2 && q.x1 > d.at).sort((m, n) => n.x0 - m.x0)[0]
                : real2.filter(q => q.x0 === d.line && q.y0 < d.at && q.y1 > d.at - 2).sort((m, n) => n.y0 - m.y0)[0]) || onWall(d.axis, d.at, d.line);
            report.doors++;
            if (!P) { report.lost.push("door " + d.axis + d.at + " on " + l.id); continue; }
            const name = d.spare ? null : (d.name || nameList[ni++] || null);
            if (name) report.named++;
            P.dn.push({ d: [d.axis, d.at], name, sign: d.sign, kind: d.kind });
        }
        for (const q of (l.lamps || [])) { const P = onWall(q.axis, q.at, q.line); if (P) P.l.push([q.axis, q.at, q.colour, q.style, q.h]); else report.lost.push("lamp " + q.axis + q.at + " on " + l.id); }
        for (const q of (l.wallItems || [])) { const P = onWall(q.axis, q.at, q.line); if (P) P.wi.push(q); else report.lost.push((q.k || "wall item") + " " + q.axis + q.at + " on " + l.id); }
        /* each tile of a Christmas garland goes with the part of the floor whose wall it hangs on */
        for (const g of (l.garlands || [])) for (let t = g.a; t < g.b; t++) { const P = onWall(g.axis, t + .5, g.line); if (P) P.gar.push({ g, t }); }
        /* a piece with no kind or no place can't be drawn, and stopped the whole build (29 Nov scan, renderer): it's reported lost instead */
        for (const p of (Array.isArray(l.props) ? l.props : [])) { if (!p || typeof p.k !== "string" || !Number.isFinite(p.x) || !Number.isFinite(p.y)) { report.lost.push((p && p.k) + " with no place on " + l.id); continue; } const run = Parts.tiles(p), end = run[run.length - 1] || [p.x, p.y], P =onLanding(p.x, p.y) || (Parts.ROWS[p.k] && at(end[0], end[1])) || at(p.x, p.y); if (!P) report.lost.push(p.k + " at " + p.x + "," + p.y + " on " + l.id); const P2 = P || real2[0]; if (!P2) continue; const c = new Set(l.cells), against = !c.has(Math.floor(p.x / 2) + "," + Math.floor((p.y - 2) / 2)) || !c.has(Math.floor((p.x - 2) / 2) + "," + Math.floor(p.y / 2)); P2.props.push([p.k, p.x, p.y, !against, p.len, p.rot, p.style, p.colour, p.lights, p.lightUp, p.noCard, !!p.night, p.rare, p.z || 0, p.treeOut || 0, p.open || 0, p.ox || 0, p.oy || 0, p.colours || "", p.ends || 0]); }

    }
    for (const q of (map.lifts || (map.lift ? [map.lift] : []))) {
        const li2 = byId(q.level); if (!li2) continue;
        /* a lift on a left wall (axis "y", 13 Nov 2026): x is the wall's line and y the first of its tiles along it */
        const left = q.axis === "y", P = left ? li2.patches.find(r => !r.notch && r.x0 === q.x && q.y >= r.y0 && q.y < r.y1) : li2.patches.find(r => !r.notch && r.y0 === q.y && q.x >= r.x0 && q.x < r.x1);
        if (P) { (P.liftList = P.liftList || []).push(left ? { left: true, x: q.x, y: q.y } : q.x); } else report.lost.push("lift at " + q.x + (left ? "," + q.y : "") + " on " + q.level);
    }
    if (map.entrance) { const q = map.entrance, li3 = byId(q.level); if (li3) { (li3.portals = li3.portals || []).push(q); } }
    const portalOk = q => !!q && (q.axis === "x" || q.axis === "y") && Number.isFinite(q.line) && Number.isFinite(q.at);      // (10 Nov scan b, renderer 6)
    for (const q of (Array.isArray(map.theatres) ? map.theatres : []).filter(portalOk)) { const li4 = byId(q.level); if (li4) { (li4.portals = li4.portals || []).push({ ...q, theatre: true }); (li4.theatres = li4.theatres || []).push(q); } }
    for (const q of (Array.isArray(map.tunnels) ? map.tunnels : []).filter(portalOk)) { const li5 = byId(q.level); if (li5) (li5.portals = li5.portals || []).push({ ...q, tunnel: true }); }
    const li = null;
    if (li) { const P = li.patches.find(q => !q.notch && q.y0 === map.lift.y && map.lift.x >= q.x0 && map.lift.x < q.x1); if (P) P.lift = map.lift.x; else report.lost.push("lift"); }
    seq.report = report;
    return seq;
}

/* tile lookups by number rather than by an "x,y" string: the line-of-sight checks ask them for every pixel (10 Nov 2026, editor speed).
   Whole tiles only; anything else, or off the grid, asks the string table as before */
function gridOf(table, x0, y0, x1, y1) {
    const W = x1 - x0, cells = new Array(Math.max(0, W * (y1 - y0))).fill(undefined);
    for (const [k, v] of table instanceof Map ? table : [...table].map(k => [k, true])) { const c = k.indexOf(","), X = +k.slice(0, c), Y = +k.slice(c + 1); if (X >= x0 && X < x1 && Y >= y0 && Y < y1) cells[(Y - y0) * W + X - x0] = v; }
    const isMap = table instanceof Map;
    return (X, Y) => (X >= x0 && X < x1 && Y >= y0 && Y < y1 && (X | 0) === X && (Y | 0) === Y) ? cells[(Y - y0) * W + X - x0] : (isMap ? table.get(X + "," + Y) : (table.has(X + "," + Y) || undefined));
}
/* The whole map in one picture (publish.js, the "mood" job) is drawn as the published squares are: 512 px squares, each with a 96 px
   margin, the same call render/worker.js and the Warren's Publish make, pasted together (15 Nov 2026 scan, renderer 2 and 3). One
   10600 x 7700 canvas held about 3 GB and took 15 to 25 s even for one square, and its own draw order (the floors and things are ordered
   among whatever the clip takes in) cut a planter differently from the squares. The picture now covers the map's own squares, grown a
   square at a time on any side where something reaches the edge. at(), view and b are as before: b's (0, 0) is a square's corner. */
const WHOLE_TILE = 512, WHOLE_PAD = 96;
function buildWhole(cfg) {
    const names = cfg.names || H.names2(), T = WHOLE_TILE; let meta = null;
    const tileOf = (tx, ty) => {
        const cx = tx * T + T / 2, cy = ty * T + T / 2, MX = (cx + 2 * cy) / 32, MY = (2 * cy - cx) / 32;
        const world = build(Object.assign({}, cfg, { names, clip: [MX, MY, 0, T + 2 * WHOLE_PAD, T + 2 * WHOLE_PAD] })), c = world.at(MX, MY, 0);
        const crop = world.b.crop(c[0] - T / 2, c[1] - T / 2, T, T); let blank = true;
        for (let i = 0; i < crop.d.length; i += 4) if ((crop.d[i] || crop.d[i + 1] || crop.d[i + 2]) && !(crop.d[i] === 7 && crop.d[i + 1] === 6 && crop.d[i + 2] === 10)) { blank = false; break; }
        if (!meta) meta = { report: world.report, avL: world.avL, doors: world.doors, base: world.view[0] + world.at(0, 0, 0)[0], baseY: world.view[1] + world.at(0, 0, 0)[1] };      // only these: a world kept alive holds its build's big arrays
        return { d: crop.d, blank };
    };
    /* the squares the floors cover, with room above for walls and what stands on the top floor, and below for a storey's drop */
    const levels = fromMap(cfg.map, names); let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const lv of levels) for (const P of lv.patches) { x0 = Math.min(x0, (P.x0 - P.y1) * 16); x1 = Math.max(x1, (P.x1 - P.y0) * 16); y0 = Math.min(y0, (P.x0 + P.y0) * 8 - P.z - 400); y1 = Math.max(y1, (P.x1 + P.y1) * 8 - P.z + 64); }
    if (x0 === Infinity) { x0 = y0 = 0; x1 = y1 = 1; }
    let tx0 = Math.floor(x0 / T), tx1 = Math.floor((x1 - 1) / T), ty0 = Math.floor(y0 / T), ty1 = Math.floor((y1 - 1) / T);
    const got = new Map(), get = (tx, ty) => { const k = tx + "," + ty; if (!got.has(k)) got.set(k, tileOf(tx, ty)); return got.get(k); };
    /* grow while a square on the edge has anything on it (at most 8 squares each way past the floors) */
    for (let guard = 0; guard < 8; guard++) {
        let grow = false;
        for (let tx = tx0; tx <= tx1; tx++) for (let ty = ty0; ty <= ty1; ty++) get(tx, ty);
        const edge = (list, f) => list.some(f);
        const xs = []; for (let tx = tx0; tx <= tx1; tx++) xs.push(tx); const ys = []; for (let ty = ty0; ty <= ty1; ty++) ys.push(ty);
        if (edge(ys, ty => !get(tx0, ty).blank)) { tx0--; grow = true; }
        if (edge(ys, ty => !get(tx1, ty).blank)) { tx1++; grow = true; }
        if (edge(xs, tx => !get(tx, ty0).blank)) { ty0--; grow = true; }
        if (edge(xs, tx => !get(tx, ty1).blank)) { ty1++; grow = true; }
        if (!grow) break;
    }
    const bw = (tx1 - tx0 + 1) * T, bh = (ty1 - ty0 + 1) * T, out = new Buf(bw, bh, "07060a");
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
        const t = get(tx, ty);
        for (let j = 0; j < T; j++) out.d.set(t.d.subarray(j * T * 4, (j + 1) * T * 4), (((ty - ty0) * T + j) * bw + (tx - tx0) * T) * 4);
        t.d = null;
    }
    /* world px (map x 0 at 0) of the picture's corner, and the same view the one-canvas build would have had there */
    const gx0 = tx0 * T, gy0 = ty0 * T, view = [meta.base + gx0, meta.baseY + gy0];
    return { report: meta.report, b: out, view: [view[0], view[1], view[0] + bw, view[1] + bh], at: (x, y, z) => [Math.round((x - y) * 16) - gx0, Math.round((x + y) * 8) - (z || 0) - gy0], cfg, avL: meta.avL, avS: undefined, doors: meta.doors, tiles: { tx0, ty0, tx1, ty1 } };
}
function build(cfg) {
    cfg = cfg || {};
    /* no clip: the whole map, square by square (cfg.oneCanvas: the old single canvas, for comparison) */
    if (!cfg.clip && cfg.map && !cfg.avatar && !cfg.avatarS && !cfg.oneCanvas) return buildWhole(cfg);
    useStyle(cfg.map);
    const names = cfg.names || H.names2();
    const levels = cfg.map ? fromMap(cfg.map, names) : plan();
    /* A to Z along the walking order */
    const QUOTA = cfg.map ? {} : { G: 16, F1: 12, F2: 7, F3: 4 };
    let ni = 0;
    for (const id of Object.keys(QUOTA)) {
        const lv = levels.find(l => l.id === id), q = QUOTA[id];
        const slots = [];
        for (const P of [...lv.patches].sort((a, c) => a.x0 - c.x0)) if (P.d) { P.dn = []; const ord = [...P.d].sort((a, c) => (a[0] === "y" ? 0 : 1) - (c[0] === "y" ? 0 : 1) || a[1] - c[1]); for (const dd of ord) { const it = { d: dd, name: null }; P.dn.push(it); slots.push(it); } }
        slots.forEach((it, i) => { if (Math.floor((i + 1) * q / slots.length) !== Math.floor(i * q / slots.length)) it.name = names[ni++] || null; });
    }
    w_total = ni;
    const MINX = -90, MAXX = 310, MINY = -130, MAXY = 120;
    const pw = (MAXX - MINX + MAXY - MINY) * 16 + 200, zSpan = 1100;
    const ox = (MAXY - MINY) * 16 - (MINX * 16) + 100 - (MAXY * 16 + 0) + 0;
    const oxx = 100 + (MAXY - MINX) * 16;
    const oyy = 100 - (MINX + MINY) * 8 + zSpan;
    const ph = (MAXX + MAXY - MINX - MINY) * 8 + 2 * zSpan + 300;
    const master = cfg.clip ? null : null;
    const cl = cfg.clip;                 // [cx, cy, w, h] in world px around at(); limits the work
    const at = (x, y, z) => [Math.round((x - y) * 16) + oxx, Math.round((x + y) * 8) + oyy - (z || 0)];
    /* BELOW: more room under the clip than over it. A wall seen at the bottom of a tile has its foot up to a storey further down, and the
       wall climbing small steps and the wall-top tidy read that foot as drawn: where it fell outside the picture they guessed instead, so the
       wallpaper by the F3 steps (85,-34) came out a column or two different in the editor's tiles and the published ones (14 Nov scan, renderer 6) */
    const BELOW = 64;
    const view = cl ? (() => { const c = at(cl[0], cl[1], cl[2]); return [c[0] - (cl[3] >> 1) - 40, c[1] - (cl[4] >> 1) - 40, c[0] + (cl[3] >> 1) + 40, c[1] + (cl[4] >> 1) + 40 + BELOW]; })() : [0, 0, pw, ph];
    const bw = view[2] - view[0], bh = view[3] - view[1];
    const out = new Buf(bw, bh, "000000"), layer = new Buf(bw, bh, "07060a");
    /* a door, or a bookcase hiding one: closed it's a still picture wider than the opening, the page draws it opening */
    const BKX = 0, BKY = 3;                     // its back on the wall's foot (8 Nov: 6 had its front there and its back in the wall)
    /* a door's pixels, by the wall line it stands in: the next part of the floor along that wall draws its own stretch of the wall after the door
       went on, and painted over the door's edge where the door straddles the join (14 Nov 2026, his: the Huts with Friends door's left side) */
    const doorPx = new Map(), doorOrBook = (w, x, y, o, it) => { const key = o.mapY ? "y|" + x : "x|" + y, own = Object.prototype.hasOwnProperty.call(layer, "set"), was = layer.set;
        /* Hallway II (28 Nov 2026): the door's wood is the wall's, so it takes the wall's palette-2 colours (its darkest edge, a colour of our own, the darkest of them); its brass stays */
        const h2 = GHP && GHP.h2 && !(it && it.kind === "book" && FLOOR_PIECES.bookdoor);
        layer.set = function (X, Y, c) { if (h2) c =c[0] === 0x24 && c[1] === 0x0a && c[2] === 0x02 ? H2_WALL.get(0x450e00) : h2c(H2_WALL, c); const r = was.call(layer, X, Y, c); if (r !== false && X >= 0 && Y >= 0 && X < bw && Y < bh) doorPx.set(Y * bw + X, key); return r; };
        try { doorOrBook0(w, x, y, o, it); } finally { if (own) layer.set = was; else delete layer.set; } };
    const doorOrBook0 = (w, x, y, o, it) => { const fp = it && it.kind === "book" && FLOOR_PIECES.bookdoor; if (!fp) return H.door(w, x, y, o); const flip = !o.mapY, s = flip ? w.S(x - .5, y) : w.S(x, y - 2.5), im = wallArt(fp.f), a0 = Math.round(s[0]), a1 = Math.round(s[1]); for (let j = 0; j < im.h; j++) for (let i = 0; i < im.w; i++) { const q = (j * im.w + i) * 4; if (im.rgba[q + 3] < 128) continue; const sx = a0 - fp.ox + i + BKX, X = flip ? 2 * a0 - sx - 1 : sx, Y = a1 - fp.oy + j - BKY, c = [im.rgba[q], im.rgba[q + 1], im.rgba[q + 2]]; layer.set(X, Y, c); if (X >= 0 && Y >= 0 && X < bw && Y < bh) w.keep[Y * bw + X] = ((c[0] << 16) | (c[1] << 8) | c[2]) + 1; } };
    /* a tint or see-through pixel of a new piece: remembered with what's under it now, and worked out after the colouring, on whatever colour the wall ends up. If something's gone over it by then, it's dropped */
    const pieceTint = (X, Y, c, A) => { if (X < 0 || Y < 0 || X >= bw || Y >= bh || furniX[Y * bw + X] !== NO_FURNI) return; const p = (Y * bw + X) * 4; w.tints.push([X, Y, c, A, (layer.d[p] << 16) | (layer.d[p + 1] << 8) | layer.d[p + 2], wallPaint[Y * bw + X]]); };
    const furniX = new Int16Array(bw * bh), furniY = new Int16Array(bw * bh), furniC = new Int32Array(bw * bh), furniRun = new Uint8Array(bw * bh), NO_FURNI = -32768;
    /* what hangs on a wall (pictures, posters, garlands): never wallpaper, whatever is done to its colour afterwards, so the wall going up
       under a floor above never copies it upwards (9 Nov 2026, his: the Leet Show poster's top showed again above it under a ledge) */
    const itemPx = new Uint8Array(bw * bh), itemUnder = new Map();
    /* an entrance's or tunnel's surround as drawn in its wall: not wallpaper for the wall-top tidy to copy up (its wainscot and beam came up
       over a tunnel as a strip of dado, 14 Nov 2026, his), and not to be painted over by it */
    const portalPx = new Uint8Array(bw * bh); let portalOn = false;
    /* stairPatch: which stairwell (1 + its index in the floor's parts) drew a stair pixel, so the wall going up under a floor above can tell a flight behind it from one in front */
    const wallOwner = new Uint16Array(bw * bh), stairPx = new Uint8Array(bw * bh), stairPatch = new Uint16Array(bw * bh), railUnder = new Map(), railAt = new Map();
    /* how many times a wall has painted each pixel: a tint (pieceTint) a wall painted over after it went down is under that wall, and is dropped */
    const wallPaint = new Uint32Array(bw * bh);
    const mask = new Uint8Array(bw * bh), zb = new Int16Array(bw * bh), fc = new Int32Array(bw * bh), done = new Uint8Array(bw * bh);
    const gx = oxx - view[0], gy = oyy - view[1];
    GH_OX = gx;
    const w = {
        keep: new Int32Array(bw * bh),
        glowing: new Int32Array(bw * bh),
        ox: gx, oy: gy, z: 0, b: layer, lamps: [], sprites: [], mats: [], tallX: TALLX, tallY: TALLY, seamX: SEAMX, seamY: SEAMY, wallTop: 101 + WALL_ADD, lampH: 106,
        S(x, y) { return [Math.round((x - y) * 16) + this.ox, Math.round((x + y) * 8) + this.oy - this.z]; },
        WX(x, y, u, h) { const p = this.S(x, y); return [p[0] + u, p[1] + Math.floor(u / 2) - h]; },
        WY(x, y, u, h) { const p = this.S(x, y); return [p[0] + u, p[1] - Math.floor(u / 2) - h]; }
    };
    const tileDraw = (X, Y, smp) => {
        const a = w.S(X, Y);
        for (let dy = 0; dy < 16; dy++) { const half = dy < 8 ? dy * 2 + 2 : (15 - dy) * 2 + 2; for (let dx = -half; dx <= half; dx++) { const c = smp(dx, dy); if (c) { const sx = a[0] + dx, sy = a[1] + dy; if (sx >= 0 && sy >= 0 && sx < bw && sy < bh) { layer.set(sx, sy, c); mask[sy * bw + sx] = 1; zb[sy * bw + sx] = w.z; fc[sy * bw + sx] = (c[0] << 16) | (c[1] << 8) | c[2]; } } } }
    };
    const inView = P => { const x0 = (P.x0 - P.y1) * 16 + gx - 200 - (xmasOn ? 120 : 0), x1 = (P.x1 - P.y0) * 16 + gx + 200 + (xmasOn ? 120 : 0), y0 = (P.x0 + P.y0) * 8 + gy - P.z - 200 - (xmasOn ? 260 : 0), y1 = (P.x1 + P.y1) * 8 + gy - P.z + 200; return !(x1 < 0 || x0 > bw || y1 < 0 || y0 > bh); };
    const xmasOn = /\+x$/.test(cfg.light || ""), way = cfg.way, Mname = String(cfg.light || "").replace("+x", "") || (cfg.map && cfg.map.light) || "sconces", M = LIGHTS[Mname] || LIGHTS.sconces, XMAS_K = new Set(["xmastree", "xmaslantern", "xmassmalltree", "xmasdrinks", "xmasduck", "snowman", "gift1", "gift2", "gift3", "gift4", "gift5", "gift6", "gift7", "gift8", "gift9", "gift10", "gift11", "xmasfir", "xmasfir2", "xmasfir4"]);
    w.lightsOff = !!M.off;
    let avL = [1, 1, 1];

    for (const lv of levels) {
        const has = new Set();
        for (const P of lv.patches) for (let X = P.x0; X < P.x1; X++) for (let Y = P.y0; Y < P.y1; Y++) has.add(X + "," + Y);
        const holes = new Set(); for (const r of (lv.holes || [])) for (let X = r.x0; X < r.x1; X++) for (let Y = r.y0; Y < r.y1; Y++) holes.add(X + "," + Y);
        if (!lv.patches.some(inView)) continue;
        /* Back walls only: where this floor's edge looks out over the floor below, that's a drop,
           not somewhere a wall belongs. */
        const belowCells = lv.below ? new Set(lv.below.src.cells) : null;
        const aboveLv = lv.src ? levels.find(q => q.src && q.src.k === lv.src.k + 1) : null, aboveCells = aboveLv ? new Set(aboveLv.src.cells) : null;
        /* ...unless there's a floor over it as well: then it's enclosed, and without a wall you'd see straight through */
        /* a door needs a wall to hang in: an edge with a door on it keeps its wall all along */
        const cellsHere = lv.src ? new Set(lv.src.cells) : null, floorAt = (X, Y) => cellsHere.has(Math.floor(X / 2) + "," + Math.floor(Y / 2));
        const doorEdge = (axis, X, Y) => {
            if (!cellsHere) return false;
            const ds = (lv.src.doors || []).filter(d => d.axis === axis && d.line === (axis === "x" ? Y : X));
            if (!ds.length) return false;
            if (axis === "x") { let a = X, b = X; while (floorAt(a - 1, Y) && !floorAt(a - 1, Y - 1)) a--; while (floorAt(b + 1, Y) && !floorAt(b + 1, Y - 1)) b++; return ds.some(d => d.at + 1 >= a && d.at <= b); }
            let a = Y, b = Y; while (floorAt(X, a - 1) && !floorAt(X - 1, a - 1)) a--; while (floorAt(X, b + 1) && !floorAt(X - 1, b + 1)) b++; return ds.some(d => d.at - 1 >= a && d.at - 2 <= b);
        };
        const airBelow = (X, Y) => !!belowCells && belowCells.has(Math.floor(X / 2) + "," + Math.floor(Y / 2)) && !(aboveCells && aboveCells.has(Math.floor(X / 2) + "," + Math.floor(Y / 2)));
        /* does the wall carry on along this line at this tile? Then the run before it has no end post. */
        const tileOf = new Map(); for (const Q of lv.patches) for (let X = Q.x0; X < Q.x1; X++) for (let Y = Q.y0; Y < Q.y1; Y++) tileOf.set(X + "," + Y, Q);
        let gx0 = 1e9, gy0 = 1e9, gx1 = -1e9, gy1 = -1e9; for (const Q of [...lv.patches, ...(lv.holes || [])]) { gx0 = Math.min(gx0, Q.x0 - 2); gy0 = Math.min(gy0, Q.y0 - 2); gx1 = Math.max(gx1, Q.x1 + 2); gy1 = Math.max(gy1, Q.y1 + 2); }
        if (gx0 > gx1) { gx0 = gy0 = 0; gx1 = gy1 = 0; }
        const tileAt = gridOf(tileOf, gx0, gy0, gx1, gy1), hasAt = gridOf(has, gx0, gy0, gx1, gy1), holeAt = gridOf(holes, gx0, gy0, gx1, gy1);
        const shownWalls = new Set((lv.src && lv.src.showWalls) || []), shown = (axis, line, t) => shownWalls.has(axis + "|" + line + "|" + t);
        const backWall = (X, Y, z) => { const Q = tileAt(X, Y); return !!Q && (z === undefined || Q.z === z) && Q.y0 === Y && !hasAt(X, Y - 1) && !holeAt(X, Y - 1) && !Q.noBack && (Q.notch || !airBelow(X, Y - 1) || doorEdge("x", X, Y) || shown("x", Y, X)); };
        const sideWall = (X, Y, z) => { const Q = tileAt(X, Y); return !!Q && (z === undefined || Q.z === z) && Q.x0 === X && !hasAt(X - 1, Y) && !holeAt(X - 1, Y) && (Q.notch || !airBelow(X - 1, Y) || doorEdge("y", X, Y) || shown("y", X, Y)); };
        layer.d.fill(0); for (let i = 0; i < layer.d.length; i += 4) { layer.d[i] = VOID[0]; layer.d[i + 1] = VOID[1]; layer.d[i + 2] = VOID[2]; layer.d[i + 3] = 255; }
        mask.fill(0); w.glowAbove = new Map(); w.keep.fill(0); w.glowing.fill(0); w.footShadows = []; w.tints = []; w.sunWins = []; w.afterAll = []; w.plates = []; w.garPx = new Set(); w.treeGlows = []; w.bigTrees = []; w.treePx = []; w.treeAll = [];
        w.lamps = [];
        wallOwner.fill(0);
        const signs = [], pushSign = signs.push.bind(signs); let signPatch = null;
        signs.push = o => pushSign({ ...o, wallZ: signPatch ? signPatch.z : w.z, wallLine: signPatch ? (o.alongY ? signPatch.x0 : signPatch.y0) : null });
        furniX.fill(NO_FURNI); itemPx.fill(0); portalPx.fill(0); stairPx.fill(0); railUnder.clear(); railAt.clear(); doorPx.clear();
        const drawSprite = s => {
            if (!s.furni) return s.draw();
            const own = Object.prototype.hasOwnProperty.call(layer, "set"), was = layer.set;
            const touched = [];
            /* a wall of another part of this floor that stands wholly in front of the ground this thing covers hides it, though that wall went down
               first: an alcove's front row lies behind the side wall that starts at its corner (29 Nov 2026, his picture: the rope post at
               Gallery -2,-1 and its sign drawn over the wallpaper of the wall starting at 0,0). Only a whole wall in front, as a raised part's things are kept behind one. */
            const R = s.tx === undefined ? null : s.foot || s.rect || { x0: Math.floor(s.tx), x1: Math.floor(s.tx) + 1, y0: Math.floor(s.ty), y1: Math.floor(s.ty) + 1 };
            /* ...a wall standing at least as high as the floor under it: a lower part's wall comes up only to this floor's edge, and what stands on the edge is above it, not behind it */
            const standP = R ? tileOf.get(Math.floor(s.tx) + "," + Math.floor(s.ty)) : null, standZ = standP ? standP.z : Infinity;
            const wallAhead = (x, y) => { if (!R || x < 0 || y < 0 || x >= bw || y >= bh) return false; const o = wallOwner[y * bw + x]; if (!o) return false; const Q = lv.patches[o - 1]; if (!Q || Q.raised || Q.notch) return false; const side = x < (Q.x0 - Q.y0) * 16 + gx;
                /* how high this pixel of the wall stands: a wall that comes up no higher than the floor under the thing doesn't hide it (the cap of a lower part's
                   wall at a floor's edge), but one standing taller than that floor does, wherever its own floor is (29 Nov 2026, his: Basement 46,15, a railing's
                   post on the end of the pit's tall wall) */
                const t = side ? Q.x0 - (x - gx) / 16 : (x - gx) / 16 + Q.y0, footY = side ? (Q.x0 + t) * 8 + gy - Q.z : (t + Q.y0) * 8 + gy - Q.z;
                if (Q.z + footY - y <= standZ + WALL_CAP) return false;
                return side ? R.x1 <= Q.x0 && R.y0 < Q.y1 : R.y1 <= Q.y0 && R.x0 < Q.x1; };      // left of its corner the pixel is its side wall's, right of it its back wall's      // left of its corner the pixel is its side wall's, right of it its back wall's
            layer.set = function (x, y, c) { if (wallAhead(x, y) || railAhead(x, y, R)) return false; was.call(layer, x, y, c); if (x >= 0 && y >= 0 && x < bw && y < bh) { const i = y * bw + x; furniX[i] = s.tx; furniY[i] = s.ty; furniRun[i] = s.run || 0; touched.push(i); } };
            s.draw();
            if (own) layer.set = was; else delete layer.set;
            for (const i of touched) { const p = i * 4; furniC[i] = (layer.d[p] << 16) | (layer.d[p + 1] << 8) | layer.d[p + 2]; }
        };
        /* A stairwell goes after everything behind it (to its left, or further back) and before everything in
           front of it (to its right, or nearer), wherever that falls among the floors' usual back-to-front order. */
        const drawList = lv.patches.filter(P => !P.notch).sort((a, c) => a.y0 - c.y0 || a.x0 - c.x0);
        for (const n of lv.patches.filter(P => P.notch).sort((a, c) => a.x0 - c.x0 || a.y0 - c.y0)) {
            const behind = Q => (Q.x1 <= n.x0 && Q.y0 < n.y1) || (Q.x0 < n.x1 && Q.x1 > n.x0 && Q.y1 <= n.y0);
            const inFront = Q => Q.x0 >= n.x1 || (Q.x0 < n.x1 && Q.x1 > n.x0 && Q.y0 >= n.y1);
            let at = 0; drawList.forEach((Q, i) => { if (behind(Q)) at = i + 1; });
            const before = drawList.slice(0, at), after = drawList.slice(at);
            drawList.length = 0; drawList.push(...before.filter(Q => !inFront(Q)), n, ...before.filter(inFront), ...after);
        }
        /* A wall with its own colours: every pixel of it is marked as it's drawn, and anything painted over it clears the mark. */
        const wallList = (lv.src && lv.src.walls) || [], wallWays = wallList.map(q => wayForWall(wayOf(cfg.single || lv.way) || WAYS.oxblood, q)), wallTag = wallList.length ? new Uint8Array(bw * bh) : null;
        const wallC = wallTag ? new Int32Array(bw * bh) : null;
        let curWall = 0;
        const colOf = (axis, line) => wallTag ? at => { const t = Math.floor((axis === "x" ? at : at - 1) / 16); curWall = 1 + wallList.findIndex(q => q.axis === axis && q.line === line && t >= q.a && t < q.b); } : null;
        const tagged = draw => {
            if (!wallTag) return draw();
            const was = layer.set;
            layer.set = function (x, y, c) { if (was.call(layer, x, y, c) === false) return false; if (x >= 0 && y >= 0 && x < bw && y < bh) { wallTag[y * bw + x] = curWall; wallC[y * bw + x] = (c[0] << 16) | (c[1] << 8) | c[2]; } };
            draw();
            layer.set = function (x, y, c) { was.call(layer, x, y, c); if (x >= 0 && y >= 0 && x < bw && y < bh) wallTag[y * bw + x] = 0; };
        };
        /* Walls you've set to half height, tile by tile: the client's low panelled wall, standing on the floor. (halfWalls is the older
           form, by 2-tile section.) */
        const halfSet = new Set((lv.src && lv.src.halfTiles) || []), garlandMemo = new Map();
        for (const k of ((lv.src && lv.src.halfWalls) || [])) { const [ax, ln, c] = k.split("|"); halfSet.add(ax + "|" + ln + "|" + (+c * 2)); halfSet.add(ax + "|" + ln + "|" + (+c * 2 + 1)); }
        const noneSet = new Set((lv.src && lv.src.noWalls) || []), portalTiles = new Set();
        for (const q of (lv.portals || [])) for (let t = 0; t < 8; t++) { const k = q.axis + "|" + q.line + "|" + (q.at + t); noneSet.add(k); portalTiles.add(k); }
        /* what an archway stands on, told to render/archway.js just as the editor tells it, so its ghost and this picture agree on pilaster
           or post and on where a run leaves the floor (28 Nov 2026 fixes, items 6 and 7). backWall/sideWall drew a pilaster against a No
           wall edge, which the editor didn't */
        const archQ = { floor: (X, Y) => { const Q = tileAt(X, Y); return !!Q && !Q.notch; }, slot: (X, Y) => { const Q = tileAt(X, Y); return !!Q && !!Q.notch; }, hole: (X, Y) => !!holeAt(X, Y),
            stands: (axis, X, Y) => axis === "x" ? !airBelow(X, Y - 1) || doorEdge("x", X, Y) || shown("x", Y, X) : !airBelow(X - 1, Y) || doorEdge("y", X, Y) || shown("y", X, Y), none: (axis, line, t) => noneSet.has(axis + "|" + line + "|" + t) };
        /* Walls set to full-height dado, tile by tile (28 Nov 2026, his): the wall pieces' dado twins (dadoPieces), on full walls and half walls alike */
        const dadoSet = new Set((lv.src && lv.src.dadoTiles) || []), T0 = w.wallTop, dadoRails = [], dadoRailPx = new Set(); const dropSkirts = [];
        w.dadoSet = dadoSet;
        const dadoX = (line, at) => dadoSet.has("x|" + line + "|" + Math.floor(at / 16)), dadoY = (line, at) => dadoSet.has("y|" + line + "|" + Math.floor((at - 1) / 16));
        /* a dado half wall: the dado wall, HALF_WALL tall, cap and all. Its far end is the dado wall's own end post, and its start the piece's own first columns, as a full wall's are */
        const dadoHalf = axis => axis === "x"
            ? { col: (at, sx, fy) => { const i = ((at % 128) + 128) % 128; dadoShortColumn(layer, dadoPieces().seamX, i, T0 + Math.floor(i / 2), sx, fy, HALF_WALL); },
                end: Q => { for (let k = 0; k < 10; k++) dadoShortColumn(layer, dadoPieces().tallX, 128 + k, T0 + Math.floor((128 + k) / 2), Q[0] + k, Q[1] + Math.floor(k / 2), HALF_WALL); },
                start: Q => { for (let i = 0; i < 24; i++) dadoShortColumn(layer, dadoPieces().tallX, i, T0 + Math.floor(i / 2), Q[0] + i, Q[1] + Math.floor(i / 2), HALF_WALL); } }
            : { col: (at, sx, fy) => { const d = at - Math.floor((at - 1) / 128) * 128, i = 138 - d; dadoShortColumn(layer, dadoPieces().seamY, i, T0 + Math.floor(d / 2), sx, fy, HALF_WALL); },
                end: Q => { for (let i = 0; i < 10; i++) dadoShortColumn(layer, dadoPieces().tallY, i, T0 + Math.floor((138 - i) / 2), Q[0] - 10 + i, Q[1] + Math.floor((10 - i) / 2), HALF_WALL); },
                start: Q => { for (let d = 1; d <= 24; d++) dadoShortColumn(layer, dadoPieces().tallY, 138 - d, T0 + Math.floor(d / 2), Q[0] - d, Q[1] + Math.floor(d / 2), HALF_WALL); } };
        const halfOf = (axis, line) => {
            if (!halfSet.size && !noneSet.size && !dadoSet.size) return {};
            const dz = !dadoSet.size ? {} : { dado: at => axis === "x" ? dadoX(line, at) : dadoY(line, at), dadoIm: dadoOf };
            if (!halfSet.size && !noneSet.size) return dz;
            const DH = dadoHalf(axis), dd = dz.dado || (() => false);
                        return axis === "x"
                ? { ...dz, seamless: at => portalTiles.has("x|" + line + "|" + Math.floor(at / 16)), none: at => noneSet.has("x|" + line + "|" + Math.floor(at / 16)), half: at => halfSet.has("x|" + line + "|" + Math.floor(at / 16)), halfCol: (at, sx, fy) => dd(at) ? DH.col(at, sx, fy) : halfWallColumn(layer, LOWX, lowX(at), sx, fy - HALF_WALL, HALF_WALL), halfEnd: (Q, at) => { if (at !== undefined && dd(at)) { DH.end(Q); return; } for (let k = 0; k < 6; k++) halfWallColumn(layer, LOWX, 128 + k, Q[0] + k, Q[1] + Math.floor(k / 2) - HALF_WALL, HALF_WALL); }, halfStart: (Q, at) => at !== undefined && dd(at) ? DH.start(Q) : lowWallStart(layer, LOWX, [0, 1, 2, 3].map(i => [i, Q[0] + i - 4]), 4, Q, HALF_WALL) }
                : { ...dz, seamless: at => portalTiles.has("y|" + line + "|" + Math.floor((at - 1) / 16)), none: at => noneSet.has("y|" + line + "|" + Math.floor((at - 1) / 16)), half: at => halfSet.has("y|" + line + "|" + Math.floor((at - 1) / 16)), halfCol: (at, sx, fy) => dd(at) ? DH.col(at, sx, fy) : halfWallColumn(layer, LOWY, lowY(at), sx, fy - HALF_WALL, HALF_WALL), halfEnd: (Q, at) => { if (at !== undefined && dd(at)) { DH.end(Q); return; } for (let k = 0; k < 6; k++) halfWallColumn(layer, LOWY, k, Q[0] - 6 + k, Q[1] + Math.floor((6 - k) / 2) - HALF_WALL, HALF_WALL); }, halfStart: (Q, at) => at !== undefined && dd(at) ? DH.start(Q) : lowWallStart(layer, LOWY, [130, 131, 132, 133].map((i, k) => [i, Q[0] + k]), 129, Q, HALF_WALL) };
        };
        /* note every pixel of a wall light as it's drawn, to put it back over the signs later */
        const lampPx = new Map();
        w.noRecess = !!cfg.map;
        const lampNoted = draw => {
            const own = Object.prototype.hasOwnProperty.call(layer, "set"), was = layer.set;
            layer.set = function (x, y, c) { was.call(layer, x, y, c); if (x >= 0 && y >= 0 && x < bw && y < bh) { const p = (y * bw + x) * 4; lampPx.set(y * bw + x, (layer.d[p] << 16) | (layer.d[p + 1] << 8) | layer.d[p + 2]); } };
            draw();
            if (own) layer.set = was; else delete layer.set;
        };
        /* Parts of a floor at different heights overlap on screen, so they go strictly back to front, and whatever stands on the
           lower parts goes in among the raised parts, so a raised part in front covers it. A flat floor skips all this. */
        const lowest = Math.min(...lv.patches.map(q => q.z)), uneven = lv.patches.some(q => q.z !== lowest);
        /* see-through: while the editor's key is held, floor above this height isn't drawn, nor anything on it */
        const cut = cfg.cut && lv.src && cfg.cut.level === lv.src.id ? cfg.cut.z : null;
        const isBehind = (A, B) => (A.x1 <= B.x0 && A.y0 < B.y1) || (A.y1 <= B.y0 && A.x0 < B.x1);
        if (uneven) {
            const left = [...drawList]; drawList.length = 0;
            while (left.length) { let i = left.findIndex(A => !left.some(B => B !== A && isBehind(B, A))); if (i < 0) i = 0; drawList.push(left.splice(i, 1)[0]); }
        }
        const raisedLater = uneven ? drawList.filter(q => q.z > lowest) : [];
        for (const q of raisedLater) q.raised = true;
        {
            const behind = (A, B) => (A.x1 <= B.x0 && A.y0 < B.y1) || (A.y1 <= B.y0 && A.x0 < B.x1), left = [...raisedLater], sorted = [];
            while (left.length) { let i = left.findIndex(A => !left.some(B => B !== A && behind(B, A))); if (i < 0) i = 0; sorted.push(left.splice(i, 1)[0]); }
            raisedLater.length = 0; raisedLater.push(...sorted.filter(q => cut === null || q.z <= cut));
        }
        /* Small steps are part of the floor, so they take the light as the floor does. Left to the wall's light they stayed dark, and any step pixel the same colour as the floor
           under it was still counted as floor and lit up, which looked like the floor showing through. */
        const litAsFloor = (z, draw) => {
            const own = Object.prototype.hasOwnProperty.call(layer, "set"), was = layer.set;
            layer.set = function (x, y, c) {
                was.call(layer, x, y, c);
                if (x < 0 || y < 0 || x >= bw || y >= bh) return;
                const i = y * bw + x, q = i * 4; if (Math.abs(layer.d[q] - c[0]) > 1 || Math.abs(layer.d[q + 1] - c[1]) > 1 || Math.abs(layer.d[q + 2] - c[2]) > 1) return;      // something in front kept this pixel
                mask[i] = 1; zb[i] = z; fc[i] = (layer.d[q] << 16) | (layer.d[q + 1] << 8) | layer.d[q + 2];
            };
            draw();
            if (own) layer.set = was; else delete layer.set;
        };
        /* small steps: a flight on the lower floor, climbing away from you */
        const zAt = (X, Y) => { const Q = tileAt(X, Y); return Q ? Q.z : null; };
        /* where a floor's walls stand: a floor raised with "raise the floor only" keeps its walls down at the old height */
        const wallZAt = (X, Y) => { const Q = tileAt(X, Y); return Q ? Q.z - (Q.floorLift || 0) : null; };
        /* Only a wall can stand between small steps and you that the order of drawing doesn't already settle: steps on a floor behind a wall (a
           corridor running off behind it) were drawn over that wall (13 Nov 2026, his, the Events Gallery). Along the line of sight from the point,
           is there a wall of this floor in front of it? */
        /* below: how far under the wall's top a point must be to count, so a flight is only taken for one behind a wall when some of it is well hidden */
        const stepSeen = (x, y, z, below = 0) => {
            /* Only the walls close in front, 8 tiles at most: on the Ground, wide carpeted flights end right at the top line of the tall wall ten
               tiles beyond a drop, and that wall is drawn cut down there, so the sums hid steps that show and left black holes in their place. */
            let t = 0, px = Math.floor(x), py = Math.floor(y); const reachT = 8, tall = (axis, line, t2) => { const k = axis + "|" + line + "|" + t2; return noneSet.has(k) ? 0 : halfSet.has(k) ? HALF_WALL : Z1; };
            while (t < reachT) {
                const tx = px + 1 - x, ty = py + 1 - y, nt = Math.min(tx, ty) + 1e-6, X = Math.floor(x + nt), Y = Math.floor(y + nt), zz = z + nt * 16, Q = tileAt(X, Y);
                if (Q && !Q.notch) {
                    const foot = Q.z - (Q.floorLift || 0) - below, top = (Y > py && backWall(X, Y)) ? tall("x", Y, X) : (X > px && sideWall(X, Y)) ? tall("y", X, Y) : 0;
                    if (top && zz <= foot + top) return false;
                }
                t = nt; px = X; py = Y;
            }
            return true;
        };
        /* A flight is cut by a wall in front only when part of it is well behind that wall. Steps whose ends just meet a wall's top line from far
           back (the Ground's wide carpeted flights over the Hallway's tall left wall) lost their end faces to sums a row or two out, leaving holes. */
        const behindWall = (alongY, c0, c1, dA, dB, lo, count) => {
            for (let c = c0 + .25; c < c1; c += .5) for (let d = dA + .1; d < dB; d += .2) { const X = alongY ? c : d, Y = alongY ? d : c; for (const z of [lo, lo + count * STEP_R]) if (!stepSeen(X, Y, z, 24)) return true; }
            return false;
        };
        /* the runs as drawn: runs along one edge that touch or overlap, with the same heights either side, are one run */
        const runs = [];
        for (const st of ((lv.src && lv.src.steps) || [])) {
            const alongY = st.axis === "y", back = alongY ? zAt(st.a, st.line - 1) : zAt(st.line - 1, st.a), near = alongY ? zAt(st.a, st.line) : zAt(st.line, st.a), toYou = st.dir === "front";
            if (back === null || near === null) continue;
            const hi = toYou ? near : back, lo = toYou ? back : near;
            if (hi <= lo || (cut !== null && hi > cut)) continue;
            runs.push({ alongY, line: st.line, a: st.a, b: st.b, toYou, hi, lo, j0: false, j1: false, x0: false, x1: false });
        }
        for (let merged = true; merged;) {
            merged = false;
            for (let i = 0; i < runs.length && !merged; i++) for (let j = i + 1; j < runs.length && !merged; j++) {
                const p = runs[i], q = runs[j];
                if (p.alongY !== q.alongY || p.line !== q.line || p.toYou !== q.toYou || p.hi !== q.hi || p.lo !== q.lo || p.a > q.b || q.a > p.b) continue;
                p.a = Math.min(p.a, q.a); p.b = Math.max(p.b, q.b); runs.splice(j, 1); merged = true;
            }
        }
        /* a run that comes out at a drop to a lower floor: the wall standing there climbs the flight and is its side, so the steps draw no end of their own */
        for (const r of runs) {
            const reach = Math.round((r.hi - r.lo) / STEP_R) * STEP_D, d0 = Math.floor(r.toYou ? r.line - reach : r.line), d1 = Math.ceil(r.toYou ? r.line : r.line + reach);
            /* only where that wall is really drawn, full height: not where it's half or none, nor where other steps cross that line instead */
            const wallAxis = r.alongY ? "y" : "x", crossed = d => ((lv.src && lv.src.steps) || []).some(st => st.axis !== wallAxis && st.dir !== "front" && st.line === r.b && d >= st.a && d < st.b);
            for (let d = d0; d < d1 && !r.noNear; d++) { const Q = r.alongY ? tileAt(r.b, d) : tileAt(d, r.b), B = r.alongY ? tileAt(r.b - 1, d) : tileAt(d, r.b - 1), k = wallAxis + "|" + r.b + "|" + d; if (uneven && Q && B && !Q.notch && !B.notch && Q.z < B.z && !noneSet.has(k) && !halfSet.has(k) && !crossed(d)) r.noNear = true; }
            /* a run that comes out at an open edge: the floor's moulding slopes down over that end (the last pass below, the same test) */
            let open = true; for (let d = d0; d < d1 && open; d++) { const k = r.alongY ? r.b + "," + d : d + "," + r.b; if (has.has(k) || holes.has(k)) open = false; }
            /* Either way that end is covered by a moulding that climbs the flight, so the steps draw no end line there: it was a column of black
               (each tread's and riser's last pixel) one row up from the edge, so it stood over the moulding as a stepped black line, the steps' side
               showing over the floor edge (14 Nov 2026, his, the Ground: the top step's corner over the moulding, a jagged line over a climbing wall). */
            r.cover1 = !!r.noNear || open;
        }
        /* Runs meeting at a corner, same heights: an outer corner (the raised floor's corner sticks out between them) gets a corner piece in the
           square beyond both ends; an inner one (both start from the corner and overlap there) needs nothing more than knowing they meet. */
        const corners = [], groupOf = new Map(), join = (p, q) => { const g = groupOf.get(p), h = groupOf.get(q); if (g && h) { if (g !== h) for (const r of h) { g.add(r); groupOf.set(r, g); } } else if (g) { g.add(q); groupOf.set(q, g); } else if (h) { h.add(p); groupOf.set(p, h); } else { const n = new Set([p, q]); groupOf.set(p, n); groupOf.set(q, n); } };
        for (const p of runs) if (p.alongY) for (const q of runs) if (!q.alongY && p.hi === q.hi && p.lo === q.lo) {
            for (const pa of [true, false]) for (const qa of [true, false]) {
                const X = pa ? p.a : p.b, Y = p.line; if (q.line !== X || (qa ? q.a : q.b) !== Y) continue;
                const ea = pa ? 1 : -1, eb = qa ? 1 : -1, n1 = p.toYou ? -1 : 1, n2 = q.toYou ? -1 : 1;
                if (n1 === -eb && n2 === -ea) {
                    if (zAt(X + (n2 > 0 ? 0 : -1), Y + (n1 > 0 ? 0 : -1)) !== p.lo) continue;      // the square beyond has to be the lower floor
                    corners.push({ X, Y, sx: n2, sy: n1, rx: q, ry: p, lo: p.lo, hi: p.hi });
                    if (pa) p.j0 = p.x0 = true; else p.j1 = p.x1 = true;
                    if (qa) q.j0 = q.x0 = true; else q.j1 = q.x1 = true;
                } else if (n1 === eb && n2 === ea) { if (pa) p.j0 = true; else p.j1 = true; if (qa) q.j0 = true; else q.j1 = true; }
                else continue;
                join(p, q);
            }
        }
        const onR = (X, Y) => (lv.rugs || []).some(r => X >= r.x0 && X < r.x1 && Y >= r.y0 && Y < r.y1), stepWay = cfg.single || lv.way;
        /* the floor's height just past a run's near end, at a point d along the way it climbs (for steps climbing towards you: their end is only seen where that floor is lower) */
        const endZOf = r => d => { const D = Math.floor(d + 1e-9), Q = r.alongY ? tileAt(r.b, D) : tileAt(D, r.b); return Q && !Q.notch ? Q.z : null; };
        /* a rug on the lower floor seen past a front run's end: the end isn't drawn over it, so the rug runs cleanly up to the step (15 Nov 2026, his: "remove them", the tan teeth behind the rope posts at G (90,48) and (96,42)). X, Y: the floor point under the pixel at the run's foot */
        /* the height of a higher floor beside a front run's first end, at d along it (its drop wall stands there), else null; none where the end joins another run or turns a corner */
        const sideZOf = r => r.toYou && !r.j0 && !r.x0 ? d => { const D = Math.floor(d + 1e-9), Q = r.alongY ? tileAt(r.a - 1, D) : tileAt(D, r.a - 1); return Q && !Q.notch && Q.z > r.lo ? Q.z : null; } : null;
        /* the same beside its last end (16 Nov 2026), where a higher floor nearer you stands past it */
        const sideZ1Of = r => r.toYou && !r.j1 && !r.x1 ? d => { const D = Math.floor(d + 1e-9), Q = r.alongY ? tileAt(r.b, D) : tileAt(D, r.b); return Q && !Q.notch && Q.z > r.lo ? Q.z : null; } : null;
        const rugUnderOf = r => (X, Y) => { const TX = Math.floor(X), TY = Math.floor(Y), Q = tileAt(TX, TY); return !!Q && !Q.notch && Q.z === r.lo && onR(TX, TY); };
        const pieceOf = r => { let a0 = null, a1 = null; for (let t = r.a; t < r.b; t++) if (r.alongY ? onR(t, r.line) || onR(t, r.line - 1) : onR(r.line, t) || onR(r.line - 1, t)) { if (a0 === null) a0 = t; a1 = t + 1; } return { alongY: r.alongY, line: r.line, c0: r.a, c1: r.b, back: !r.toYou, j0: r.j0, j1: r.j1, x0: r.x0, x1: r.x1, noNear: !!r.noNear, cover1: !!r.cover1, carpet: a0 === null ? null : [a0, a1], endZ: r.toYou ? endZOf(r) : null, rugUnder: r.toYou ? rugUnderOf(r) : null, sideZ: sideZOf(r), sideZ1: sideZ1Of(r), src: r }; };
        const hidden = r => { if (r.hidden === undefined) { const reach = Math.round((r.hi - r.lo) / STEP_R) * STEP_D; r.hidden = behindWall(r.alongY, r.a, r.b, r.toYou ? r.line - reach : r.line, r.toYou ? r.line : r.line + reach, r.lo, Math.round((r.hi - r.lo) / STEP_R)); } return r.hidden; };
        const groups = new Map();      // each group of joined runs, drawn as one surface
        for (const g of new Set(groupOf.values())) { const pieces = [...g].map(pieceOf), byRun = new Map(pieces.map(q => [q.src, q])); const cs = corners.filter(k => g.has(k.ry)).map(k => ({ ...k, rx: byRun.get(k.rx), ry: byRun.get(k.ry) })); const G = { runs: pieces, corners: cs, vis: [...g].some(hidden) ? stepSeen : null }; for (const r of g) groups.set(r, G); }
        for (const r of runs) {
            const { alongY, toYou, hi, lo } = r, st = { line: r.line, a: r.a, b: r.b }, carpet = pieceOf(r).carpet;
            const count = Math.round((hi - lo) / STEP_R), reach = count * STEP_D, f = { axis: alongY ? "y" : "x", c0: st.a, c1: st.b, dTop: st.line, dStart: st.line - reach, steps: count, rise: STEP_R, tread: STEP_D, zB: lo, carpet, way: stepWay, tiled: true, vis: hidden(r) ? stepSeen : null, near: r.noNear ? false : undefined, cover1: !!r.cover1, endZ: toYou ? endZOf(r) : null, rugUnder: toYou ? rugUnderOf(r) : null, sideZ: sideZOf(r), sideZ1: sideZ1Of(r) };
            const along = toYou ? Math.floor(st.line - reach) : st.line;
            const d0 = toYou ? Math.floor(st.line - reach) : st.line, d1 = toYou ? st.line : Math.ceil(st.line + reach);
            const G = groups.get(r), sOf = (X, Y) => { const d = alongY ? Y : X; return toYou ? st.line - d : d - st.line; };
            const dA = toYou ? st.line - reach : st.line, dB = toYou ? st.line : st.line + reach;
            const draw = G ? () => stepGroup(w, { runs: G.runs, corners: G.corners, steps: count, zB: lo, way: stepWay, vis: G.vis, box: alongY ? { x0: st.a, x1: st.b, y0: dA, y1: dB } : { x0: dA, x1: dB, y0: st.a, y1: st.b },
                only: (X, Y) => { const c = alongY ? X : Y, s = sOf(X, Y); return c >= st.a - 1e-6 && c <= st.b + 1e-6 && s >= -1e-6 && s <= reach + 1e-6; } }) : () => toYou ? flightUpToYou(w, f) : flight(w, f);
            /* A FLIGHT GOES IN A TILE AT A TIME (27 Nov 2026, his: furniture and walls beside steps facing away drew over
               them). Queued whole, it sorted by its farthest corner, so anything standing beside it further along came after it and covered the
               treads in front. Each tile's slice now sorts with that tile, as the rope and the archway do. And the same for a flight
               climbing away from you: a planter on the higher floor further along came after it and covered its top treads. */
            /* each slice waits only for its own tile's part of the floor (rect), as before a whole flight waited for all of its parts */
            {
                /* each slice looks only at its own tile (28 Nov 2026, his: the editor was very slow to redraw): with the run's whole box, every slice
                   scanned the whole run and kept one tile of it, so a long run cost its length squared (a gallery square took up to 19s). What a
                   slice keeps (only) lies in its tile, so its box is that tile within the run: the same pixels */
                const runBox = alongY ? { x0: st.a, x1: st.b, y0: dA, y1: dB } : { x0: dA, x1: dB, y0: st.a, y1: st.b }, cellBox = (X, Y) => ({ x0: Math.max(runBox.x0, X), x1: Math.min(runBox.x1, X + 1), y0: Math.max(runBox.y0, Y), y1: Math.min(runBox.y1, Y + 1) });
                const sliceOf = (X, Y) => G ? () => stepGroup(w, { runs: G.runs, corners: G.corners, steps: count, zB: lo, way: stepWay, vis: G.vis, box: cellBox(X, Y),
                    only: (PX, PY) => { if (Math.floor(PX) !== X || Math.floor(PY) !== Y) return false; const c = alongY ? PX : PY, s2 = sOf(PX, PY); return c >= st.a - 1e-6 && c <= st.b + 1e-6 && s2 >= -1e-6 && s2 <= reach + 1e-6; } }) : () => (toYou ? flightUpToYou : flight)(w, { ...f, cell: { X, Y } });
                for (let c = st.a; c < st.b; c++) for (let d = d0; d < d1; d++) { const X = alongY ? c : d, Y = alongY ? d : c, one = sliceOf(X, Y);
                    (lv.later = lv.later || []).push({ withFloor: true, depth: X + Y + .5, tx: X, ty: Y, rect: { x0: X, x1: X + 1, y0: Y, y1: Y + 1 }, draw: () => litAsFloor((hi + lo) / 2, one) }); }
            }
        }
        /* each outer corner's piece, on the lower floor's tile at the corner */
        for (const k of corners) {
            const G = groups.get(k.ry), count = Math.round((k.hi - k.lo) / STEP_R), reach = count * STEP_D;
            const xa = Math.min(k.X, k.X + k.sx * reach), xb = Math.max(k.X, k.X + k.sx * reach), ya = Math.min(k.Y, k.Y + k.sy * reach), yb = Math.max(k.Y, k.Y + k.sy * reach);
            const TX = k.X + (k.sx > 0 ? 0 : -1), TY = k.Y + (k.sy > 0 ? 0 : -1);
            (lv.later = lv.later || []).push({ withFloor: true, depth: TX + TY + .5, tx: TX, ty: TY, rect: { x0: Math.floor(xa), x1: Math.ceil(xb), y0: Math.floor(ya), y1: Math.ceil(yb) }, draw: () => litAsFloor((k.hi + k.lo) / 2, () => stepGroup(w, { runs: G.runs, corners: G.corners, steps: count, zB: k.lo, way: stepWay, vis: G.vis, box: { x0: xa, x1: xb, y0: ya, y1: yb },
                only: (X, Y) => X >= xa - 1e-6 && X <= xb + 1e-6 && Y >= ya - 1e-6 && Y <= yb + 1e-6 })) });
        }
        /* (29 Nov 2026, his: "parts of these railings get overlapped by the floor/rug/planters on the floor at the top of those stairs") a stair's
           rails, as their pixels go down, so what's drawn after them can tell whether it really stands in front. A rail runs the length of its
           flight, but in the order it counts as one tile at the flight's top: a planter beside the far rail further down, or by the stair head,
           counted as nearer and was drawn over it. A thing beside a rail (its line of sight crosses the rail's line within the rail's length) is
           behind it if it's on the far side of that line; past either end, the nearer diagonal decides */
        const railRecs = new Map(), railRecOf = f => { let r = railRecs.get(f); if (!r) railRecs.set(f, r = { alongY: f.axis === "y", d0: f.dTop - (f.landRun || 0), d1: f.dTop + f.steps * .5 + (f.run || 0) }); return r; };
        const noteRail = (x, y, r, X, Y) => { if (x >= 0 && y >= 0 && x < bw && y < bh) railAt.set(y * bw + x, { r, X, Y }); };
        const railAhead = (x, y, R) => { if (!R || x < 0 || y < 0 || x >= bw || y >= bh) return false; const q = railAt.get(y * bw + x); if (!q) return false;
            const cx = (R.x0 + R.x1) / 2, cy = (R.y0 + R.y1) / 2, cr = q.r.alongY ? q.X : q.Y, cw = q.r.alongY ? cx : cy, dw = q.r.alongY ? cy : cx, at = dw + cr - cw;
            if (at >= q.r.d0 && at <= q.r.d1) return cr > cw; return q.X + q.Y > cx + cy; };
        /* A stair's rail is in front of everything but what stands between it and you: this floor's own parts and walls, on the line of sight */
        const seesRail = (x, y, z) => {
            let t = 0, px = Math.floor(x), py = Math.floor(y); const reach = (Z1 + 64) / 16;
            while (t < reach) {
                const tx = px + 1 - x, ty = py + 1 - y, nt = Math.min(tx, ty) + 1e-6, X = Math.floor(x + nt), Y = Math.floor(y + nt), zz = z + nt * 16, Q = tileAt(X, Y);
                if (Q && !Q.notch) { if (zz <= Q.z) return false; if ((Y > py && backWall(X, Y) && zz <= Q.z + Z1 + 4) || (X > px && sideWall(X, Y) && zz <= Q.z + Z1 + 4)) return false; }      // a rail's pixels stand a little off the point tested
                t = nt; px = X; py = Y;
            }
            return true;
        };
        /* Following the line of sight towards you from a point: higher on it is nearer. Is there a floor at or above it on the way? */
        const highestFloor = uneven ? Math.max(...lv.patches.filter(q => !q.notch).map(q => q.z)) : 0;
        const coveredByFloor = (x, y, z) => {
            let t = 0, px = Math.floor(x), py = Math.floor(y); const Q0 = tileAt(px, py); if (Q0 && !Q0.notch && z < Q0.z - .5) return true;
            while (z + t * 16 <= highestFloor) {
                const tx = px + 1 - x, ty = py + 1 - y, nt = Math.min(tx, ty) + 1e-6, X = Math.floor(x + nt), Y = Math.floor(y + nt), Q = tileAt(X, Y);
                if (Q && !Q.notch && z + nt * 16 < Q.z - .5) return true;
                t = nt; px = X; py = Y; if (t > 40) break;
            }
            return false;
        };
        /* Is this pixel a wall of a part on the lowest floor that stands in front of R? Those walls go on first, before any raised part, so
           what is drawn later and lies behind them must leave their pixels alone: a raised part (drawPatch) and a drop's wall alike. The drop's
           wall didn't ask, and the face of a raised floor further back painted its moulding across the top of a nearer wall's end (28 Nov 2026,
           his: the Events Gallery's Basement, the framed wall at x54 where it meets the raised floor's corner at 46,16) */
        const lowWallInFront = (x, y, R) => { if (x < 0 || y < 0 || x >= bw || y >= bh) return false; const o = wallOwner[y * bw + x]; if (!o) return false; const Q = lv.patches[o - 1]; return !Q.raised && !Q.notch && (R.x1 <= Q.x0 && R.y0 < Q.y1 || R.y1 <= Q.y0 && R.x0 < Q.x1); };
        /* every drop, as a straight stretch of wall on the lower floor, drawn with what stands on the floors so the higher floor can't paint over it */
        if (uneven) {
            const T = w.wallTop, stepsOn = (axis, line, t) => ((lv.src && lv.src.steps) || []).some(st => st.axis !== axis && st.dir !== "front" && st.line === line && t >= st.a && t < st.b);
            const doorsOn = (lv.src && lv.src.doors) || [], noWall = new Set((lv.src && lv.src.noWalls) || []), lowWall = new Set((lv.src && lv.src.halfTiles) || []);
            /* Small steps that run out to the edge of their floor where a lower floor lies beyond: the wall standing on that lower floor takes
               its top down the flight with the moulding on it, the way an open edge's moulding slopes down beside small steps (13 Nov 2026, his:
               it stayed a square block there). The same profile as that slope, so the two read alike. axis/line: the wall's; at: along it. */
            const stepSlope = (axis, line, at) => {
                let top = null;
                for (const r of runs) {
                    if (r.alongY !== (axis === "y") || r.b !== line) continue;
                    const reach = Math.round((r.hi - r.lo) / STEP_R) * STEP_D, t = r.toYou ? r.line - at : at - r.line;
                    if (t < 0 || t > reach + STEP_LIP / (STEP_R / STEP_D)) continue;
                    const z = stepEdgeZ(t, r.hi, r.lo, reach);
                    if (top === null || z > top) top = z;
                }
                return top;
            };
            const tiled = axis => { const out = new Map(); for (const [key, Q] of tileOf) { if (Q.notch) continue; const [X, Y] = key.split(",").map(Number), B = tileOf.get(axis === "x" ? X + "," + (Y - 1) : (X - 1) + "," + Y); if (!B || B.notch || B.z <= Q.z) continue; const line = axis === "x" ? Y : X, t = axis === "x" ? X : Y; if (stepsOn(axis, line, t)) continue; if (!out.has(line)) out.set(line, []); out.get(line).push({ t, z: Q.z, top: B.z, B }); } return out; };
            for (const axis of ["x", "y"]) for (const [line, list] of tiled(axis)) {
                list.sort((p, q) => p.t - q.t);
                for (let i = 0; i < list.length;) {
                    let j = i + 1; while (j < list.length && list[j].t === list[j - 1].t + 1 && list[j].z === list[i].z && list[j].top === list[i].top) j++;
                    /* tops: the raised parts behind it, whose front face it is (28 Nov fixes, item 17) */
                    const a = list[i].t, b = list[j - 1].t + 1, zr = list[i].z, drop = list[i].top - zr, tops = [...new Set(list.slice(i, j).map(e => e.B))]; i = j;
                    if (cut !== null && zr + drop > cut) continue;
                    const hasDoor = doorsOn.some(d => d.axis === axis && d.line === line && (axis === "x" ? d.at < b && d.at + 2 > a : d.at - 2 < b && d.at > a)), H = hasDoor ? Math.max(drop, DOOR_WALL) : drop;
                    const col = colOf(axis, line), capped = H > drop, state = t => { const k = axis + "|" + line + "|" + t; return noWall.has(k) ? "none" : lowWall.has(k) ? "half" : "full"; };
                    const onP = tileOf.get(axis === "x" ? a + "," + line : line + "," + a);
                    const liftBy = ((cfg.map && cfg.map.lifts) || []).filter(q => lv.src && q.level === lv.src.id && (axis === "x" ? q.axis !== "y" && q.y === line && q.x < b + 1 && q.x + 4 > a : q.axis === "y" && q.x === line && q.y < b + 1 && q.y + 4 > a)).map(q => q.x + q.y - .4);
                    /* a wall that climbs small steps beside it stands in front of them: it goes after them, or their treads cover its moulding */
                    let sloped = false, sa = Infinity, sb = -Infinity; for (let t = a; t < b; t++) for (let u = 0; u < 16; u += 3) if (stepSlope(axis, line, t + (u + .5) / 16) !== null) { sloped = true; sa = Math.min(sa, t); sb = Math.max(sb, t + 1); }
                    /* Its sloped stretch stands over the floor behind it, the part the flight stands on, so that stretch is drawn on its own after
                       that part (over): going down with the rest of the wall, before that floor when the order had to be broken, the floor's edge
                       painted over the top of the slope and showed as a light triangle of tiles between the moulding and the wall below (14 Nov 2026,
                       his, the Ground's y34 flight by x122). The level rest of the wall keeps its place, or a flight beside its end lost its corner. */
                    const runRect = axis === "x" ? { x0: a, x1: b, y0: line, y1: line + 1 } : { x0: line, x1: line + 1, y0: a, y1: b };
                    for (const part of sloped ? ["level", "slope"] : ["all"]) (lv.later = lv.later || []).push({ withFloor: true, tops, runRect, dropAxis: axis, depth: Math.min((axis === "x" ? a + line : line + a) - .2, ...liftBy), tx: axis === "x" ? a : line, ty: axis === "x" ? line : a, ...(sloped ? { rect: axis === "x" ? { x0: a, x1: b, y0: line, y1: line + 1 } : { x0: line, x1: line + 1, y0: a, y1: b } } : {}), ...(part === "slope" ? { over: axis === "x" ? { x0: sa, x1: sb, y0: line - 1, y1: line } : { x0: line - 1, x1: line, y0: sa, y1: sb } } : {}), draw: () => tagged(() => {
                        const zs = w.z; w.z = zr;
                        /* However the order comes out, a floor nearer on the line of sight covers this wall: a part of the same height diagonally in front of the one above it mustn't get its corner painted over */
                        const under = Object.prototype.hasOwnProperty.call(layer, "set") ? layer.set : null;
                        layer.set = function (x, y, c) {
                            const d = (x - gx) / 16, X = axis === "x" ? line + d : line, Y = axis === "x" ? line : line - d, z = (X + Y) * 8 + gy - y;
                            if (coveredByFloor(X, Y, z) || lowWallInFront(x, y, runRect)) return;
                            /* going down after its floor now, it would cover a railing or furniture already drawn there: they stay on top, as when it went first */
                            if (part === "slope" && x >= 0 && y >= 0 && x < bw && y < bh) { const i = y * bw + x, p = i * 4; if (furniX[i] !== NO_FURNI && ((layer.d[p] << 16) | (layer.d[p + 1] << 8) | layer.d[p + 2]) === furniC[i]) return; }
                            if (under) under.call(layer, x, y, c); else Buf.prototype.set.call(layer, x, y, c);
                        };
                        /* Small steps running along this wall's foot on its own floor cover its foot, skirting and all (they go down after it), so it ran
                           down behind their treads with no skirting along them. Its columns there are noted as drawn, and once the steps are down its skirting
                           goes back on above them (dropSkirts) (29 Nov 2026, his pictures: the Events Gallery's panelled walls beside the Basement's flights). */
                        const footSpans = (GHP ? (lv.src && lv.src.steps) || [] : []).filter(f2 => f2.axis === axis && f2.a === line).map(f2 => {
                            const bk = axis === "x" ? zAt(f2.line - 1, line) : zAt(line, f2.line - 1), nr = axis === "x" ? zAt(f2.line, line) : zAt(line, f2.line);
                            /* a flight: a single small step already takes the skirting up with it */
                            if (bk === null || nr === null || Math.abs(bk - nr) <= 2 * STEP_R || Math.min(bk, nr) !== zr) return null; const reach = Math.round(Math.abs(bk - nr) / STEP_R) * STEP_D;
                            const rise = Math.abs(bk - nr); return f2.dir === "front" ? [f2.line - reach, f2.line, rise] : [f2.line, f2.line + reach, rise];
                        }).filter(Boolean);
                        for (let t = a; t < b; t++) {
                            const st = state(t); if (st === "none") continue;
                            for (let u = 0; u < 16; u++) {
                                const at = axis === "x" ? t * 16 + u : t * 16 + 1 + u; if (col) col(at);
                                const low = st === "half";
                                const pos = t + (u + .5) / 16, stepRise = footSpans.reduce((m, r) => pos >= r[0] && pos < r[1] ? Math.max(m, r[2]) : m, 0), onSteps = stepRise > 0;
                                /* where small steps come down to this wall from the floor above it, its top comes down with them */
                                const slope = !low && !capped ? stepSlope(axis, line, t + (u + .5) / 16) : null, Hc = slope === null ? H : Math.max(1, Math.round(slope - zr));
                                if (part === "level" ? slope !== null : part === "slope" && slope === null) continue;
                                /* a dado tile (28 Nov 2026): the dado twin of the same column, the rail under the cap, or under the floor above's moulding where there's no cap */
                                const dd = dadoSet.has(axis + "|" + line + "|" + t);
                                const short = (im, i, fr, sx, fy, h) => dd ? dadoShortColumn(layer, dadoOf(im), i, fr, sx, fy, capped ? h + WALL_CAP : h, capped ? undefined : FLOOR_EDGE.length) : shortWallColumn(layer, im, i, fr, sx, fy, h, capped);
                                const lowCol = (im, i, sx, fy, ffr) => dd ? dadoShortColumn(layer, dadoOf(im), i, ffr, sx, fy, H) : null;
                                const plain = (im, i, fr, sx, fy) => { if (GHP && !capped && H <= GH_EDGE_MAX) ghEdgeColumn(layer, sx, fy, Hc); else short(im, i, fr, sx, fy, Hc); if (onSteps && sx >= 0 && sx < bw && fy >= 0 && fy < bh && Hc > 0) { const top = Math.max(0, fy - Hc + 1), snap = new Int32Array(fy - top + 1); for (let y = top; y <= fy && y < bh; y++) { const p = (y * bw + sx) * 4; snap[y - top] = (layer.d[p] << 16) | (layer.d[p + 1] << 8) | layer.d[p + 2]; } dropSkirts.push({ sx, fy, top, snap, stepRise }); } };
                                if (axis === "x") {
                                    const m = Math.floor(at / 128) * 8, i2 = ((at % 128) + 128) % 128, p = w.S(m, line), raw = at < a * 16 + 24;
                                    if (low) { if (dd) lowCol(SEAMX, i2, p[0] + i2, p[1] + Math.floor(i2 / 2), T + Math.floor(i2 / 2)); else halfWallColumn(layer, LOWX, lowX(at), p[0] + i2, p[1] + Math.floor(i2 / 2) - H, H); }
                                    else if (raw && capped) { const q = w.S(a, line), r = at - a * 16; short(TALLX, r, T + Math.floor(r / 2), q[0] + r, q[1] + Math.floor(r / 2), H); }
                                    else plain(SEAMX, i2, T + Math.floor(i2 / 2), p[0] + i2, p[1] + Math.floor(i2 / 2));
                                } else {
                                    const m = Math.floor((at - 1) / 128) * 8, d = at - m * 16, i2 = 138 - d, p = w.S(line, m), raw = at <= a * 16 + 24;
                                    if (low) { if (dd) lowCol(SEAMY, i2, p[0] - 138 + i2, p[1] + Math.floor(d / 2), T + Math.floor(d / 2)); else halfWallColumn(layer, LOWY, lowY(at), p[0] - 138 + i2, p[1] + Math.floor(d / 2) - H, H); }
                                    else if (raw && capped) { const q = w.S(line, a), r = at - a * 16; short(TALLY, 138 - r, T + Math.floor(r / 2), q[0] - r, q[1] + Math.floor(r / 2), H); }
                                    else plain(SEAMY, i2, T + Math.floor(d / 2), p[0] - 138 + i2, p[1] + Math.floor(d / 2));
                                }
                            }
                        }
                        /* its far end, finished like any wall's */
                        if (part !== "slope" && state(b - 1) !== "none" && (capped || state(b - 1) === "half")) {
                            if (col) col(axis === "x" ? b * 16 - 1 : b * 16);
                            const low = state(b - 1) === "half", dd = dadoSet.has(axis + "|" + line + "|" + (b - 1));
                            /* a dado end: the dado wall's own post, as tall as the wall (and its cap) */
                            const endCol = (im, i, fr, sx, fy) => dadoShortColumn(layer, dadoOf(im), i, fr, sx, fy, low ? H : H + WALL_CAP, low || capped ? undefined : FLOOR_EDGE.length);
                            if (dd && axis === "x") { const q = w.S(b, line); for (let k = 0; k < 10; k++) endCol(TALLX, 128 + k, T + Math.floor((128 + k) / 2), q[0] + k, q[1] + Math.floor(k / 2)); }
                            else if (dd) { const q = w.S(line, b); for (let k = 0; k < 10; k++) endCol(TALLY, k, T + Math.floor((138 - k) / 2), q[0] - 10 + k, q[1] + Math.floor((10 - k) / 2)); }
                            else if (axis === "x") { const q = w.S(b, line); for (let k = 0; k < (low ? 6 : 10); k++) { if (low) halfWallColumn(layer, LOWX, 128 + k, q[0] + k, q[1] + Math.floor(k / 2) - H, H); else shortWallColumn(layer, TALLX, 128 + k, T + Math.floor((128 + k) / 2), q[0] + k, q[1] + Math.floor(k / 2), H, capped); } }
                            else { const q = w.S(line, b); for (let k = 0; k < (low ? 6 : 10); k++) { const span = low ? 6 : 10; if (low) halfWallColumn(layer, LOWY, k, q[0] - span + k, q[1] + Math.floor((span - k) / 2) - H, H); else shortWallColumn(layer, TALLY, k, T + Math.floor((138 - k) / 2), q[0] - span + k, q[1] + Math.floor((span - k) / 2), H, capped); } }
                        }
                        if (under) layer.set = under; else delete layer.set;
                        w.z = zs;
                    }) });
                }
            }
        }
        /* decorative floor edges: each run stands with the furniture, on the floor it belongs to, and climbs any small steps it's on */
        if (lv.src && lv.src.edgeItems) {
            /* The flight beside a spot along a run: t, how far down the flight from its top line; rise and depth. A run along y sits beside a
               flight climbing along y. It reaches a tread past the flight's foot, as the moulding does. */
            const flightAt = (axis, across, along) => {
                for (const st of (lv.src.steps || [])) {
                    if (st.axis !== axis || across < st.a || across >= st.b) continue;
                    const alongY = st.axis === "y", back = alongY ? zAt(st.a, st.line - 1) : zAt(st.line - 1, st.a), near = alongY ? zAt(st.a, st.line) : zAt(st.line, st.a), toYou = st.dir === "front";
                    if (back === null || near === null) continue;
                    const rise = toYou ? near - back : back - near; if (rise <= 0) continue;
                    const depth = Math.round(rise / STEP_R) * STEP_D, t = toYou ? st.line - along : along - st.line;
                    if (t >= 0 && t <= depth + STEP_D) return { t, rise, depth, way: toYou ? -1 : 1 };
                }
                return null;
            };
            /* The rail climbs along the steps' noses, the same profile as the moulding and a climbing wall's top beside them (stepEdgeZ), so the
               two bend together: level over the top tread, down from the first step, and onto the lower floor a tread past the last. It went
               straight from the top line to the foot, bending a step before the moulding (14 Nov 2026, his). Measured up from the lower floor. */
            const flightLift = (axis, across, along) => { const f = flightAt(axis, across, along); return f ? stepEdgeZ(f.t, f.rise, 0, f.depth) : 0; };
            /* A post on the slope stands on a step's nose, where the noses' line touches the tread; between two noses it would float over the
               tread by up to a step. Moved down to the next nose, or to the floor at the foot: a post at the old foot goes to the new one. */
            const flightPost = (axis, across, along) => {
                const f = flightAt(axis, across, along); if (!f || f.t <= STEP_D || f.t >= f.depth + STEP_D) return along;
                const k = Math.min(Math.round(f.depth / STEP_D) + 1, Math.floor(f.t / STEP_D) + 1);
                return along + (k * STEP_D - f.t) * f.way;
            };
            for (const run0 of EdgeItems.runsOf(lv.src.edgeItems)) {
                const onTile = t => run0.axis === "x" ? [t, run0.dir > 0 ? run0.line : run0.line - 1] : [run0.dir > 0 ? run0.line : run0.line - 1, t];
                /* A run stops only where the floor under it stops, or jumps to another height with no small steps between: there each side ends
                   in its own post. Where small steps join two parts of the floor it's one rail climbing them, so it was laid out as two, with two
                   posts side by side at the join (14 Nov 2026, his). Each tile still takes its own place among the furniture. */
                const liftOf = zBase => along => { const t = onTile(Math.floor(along)), z = zAt(t[0], t[1]); return (z === null ? 0 : z - zBase) + flightLift(run0.axis === "x" ? "x" : "y", run0.axis === "x" ? t[1] : t[0], along); };
                const jumps = t => { const L = liftOf(0); return Math.abs(L(t - .02) - L(t + .02)) > 1; };
                const pieces = []; let a = null, prev = null;
                for (let t = run0.a; t <= run0.b; t++) {
                    const q = t < run0.b ? tileOf.get(onTile(t).join(",")) : null;
                    if (a !== null && (!q || (prev !== q && ((prev && prev.raised) || q.raised) && jumps(t)))) { pieces.push({ ...run0, a, b: t }); a = null; }
                    if (a === null && q) a = t;
                    prev = q;
                }
                for (const run of pieces) {
                    const first = onTile(run.a), zBase = zAt(first[0], first[1]); if (zBase === null || (cut !== null && zBase > cut)) continue;
                    /* worked out once, the first time any tile of it is drawn */
                    let px = null;
                    const pixelsOf = () => {
                        if (px) return px;
                        const zs = w.z; w.z = zBase;
                        const at = (fx, fy) => w.S(fx, fy), lift = liftOf(zBase), postAt = along => { const t = onTile(Math.floor(along)); return flightPost(run0.axis === "x" ? "x" : "y", run0.axis === "x" ? t[1] : t[0], along); };
                        px = new Map(); for (const q of EdgeItems.pixels(run, at, lift, postAt)) { if (!px.has(q[3])) px.set(q[3], []); px.get(q[3]).push(q); }
                        w.z = zs; return px;
                    };
                    /* each tile of it takes its own place among the furniture: a back edge goes behind what stands on that tile, a front edge in front of it */
                    for (let t = run.a; t < run.b; t++) {
                        const tile = onTile(t);
                        const owner = tileOf.get(tile.join(","));
                        (lv.later = lv.later || []).push({ depth: tile[0] + tile[1] + (run.dir > 0 ? -.1 : .6), tx: tile[0], ty: tile[1], furni: true, railEdge: { axis: run.axis, line: run.line, t }, rect: { x0: tile[0], x1: tile[0] + 1, y0: tile[1], y1: tile[1] + 1 }, foot: run.axis === "x" ? { x0: tile[0], x1: tile[0] + 1, y0: tile[1] + (run.dir > 0 ? 0 : 1), y1: tile[1] + (run.dir > 0 ? 0 : 1) } : { x0: tile[0] + (run.dir > 0 ? 0 : 1), x1: tile[0] + (run.dir > 0 ? 0 : 1), y0: tile[1], y1: tile[1] + 1 }, draw: () => {
                            for (const [X, Y, c] of (pixelsOf().get(t) || [])) {
                                layer.set(X, Y, c);
                                if (w.keep && X >= 0 && Y >= 0 && X < bw && Y < bh) w.keep[Y * bw + X] = ((c[0] << 16) | (c[1] << 8) | c[2]) + 1;
                            }
                        } });
                    }
                }
            }
        }
        /* what stands on a part of the floor goes into the queue. A raised part's goes in before anything is drawn, so the queue can be put in order with all of it there. */
        const queueScenery = P => {
            const zn = w.z, inReach = (x, y, m) => { const sx = (x - y) * 16 + gx, sy = (x + y) * 8 + gy - zn; return sx > -m && sx < bw + m && sy > -m && sy < bh + m; };
            /* scenery */
            w.partAt = q => { const zq = zAt(q.x, q.y); if (cut !== null && zq !== null && zq > cut) return false; w.z = zq === null ? P.z : zq; return true; };
            const here = w.sprites;
            /* how much taller a tall pillar must be for its top to meet the underside of the floor above: that floor's height over this tile, less its 12px edge and the pillar's own 94px */
            const tallBy = (X, Y, z) => { const c = Math.floor(X / 2) + "," + Math.floor(Y / 2), up = ((lv.src ? lv.src.k : 0) + 1) * Z1 + ((aboveLv && aboveLv.src.rise && aboveLv.src.rise[c]) || 0); return Math.max(0, up - 12 - z - 94); };
            /* on a landing: at the landing's height, and drawn here, seen only through the stairwell's opening like the rest of it */
            const landingOf = P.notch ? (P.sf || []).find(f => f.landing) : null, landZ = landingOf ? landingOf.landing.z : null, landingQueue = [];
            if (landingOf) w.partAt = () => { if (cut !== null && landZ > cut) return false; w.z = landZ; return true; };
            /* at Christmas the giant tree covers the statue's seats and planters; a sliver of planter showed between its skirt and the pillars
               (10 Nov scan, renderer 8), so what sits wholly inside the tree's keep-out isn't drawn then */
            if (xmasOn && lv.treeBoxes === undefined) { lv.treeBoxes = []; for (const Q of lv.patches) for (const q of (Q.props || [])) if (q[0] === "statue") { const n = Math.max(0, Math.min(6, q[14] || 0)); lv.treeBoxes.push([q[1] - n, q[2] - n, q[1] + 2 + n, q[2] + 2 + n]); } }
            const underTree = (k, x, y, p) => xmasOn && lv.treeBoxes && lv.treeBoxes.length && /^(sofa|ero|chair|table|smtable)/.test(k) && Parts.tiles({ k, x, y, len: p[4], rot: p[5] }).every(([a, b]) => lv.treeBoxes.some(r => a >= r[0] && a < r[2] && b >= r[1] && b < r[3]));
            for (const p of (P.props || [])) {
                const [k, x, y] = p;
                if (!inReach(x, y, k === "statue" && xmasOn ? 480 : 340)) continue;
                if (underTree(k, x, y, p)) continue;
                if (landingOf) w.z = landZ;
                w.sprites = landingOf ? landingQueue : (lv.later = lv.later || []);      // one queue for every part of a floor, or a raised part's things paint over what stands on the part next to it      // all in one queue, or what stands against a wall gets painted over by what is behind it
                const from = w.sprites.length; let partsNow = null;
                /* Half a tile off the grid (p.ox / p.oy = .5, placed holding Z, 28 Nov 2026): the piece stays on its own tile for everything that goes by
                   tile (which part of the floor, its light, what it blocks) and is only drawn shifted, by moving where w.S puts things while it's built */
                const hx = p[16] || 0, hy = p[17] || 0, S0 = (hx || hy) ? w.S : null;
                if (S0) { const dx = (hx - hy) * 16, dy = (hx + hy) * 8; w.S = function (a, b) { const s = S0.call(this, a, b); return [s[0] + dx, s[1] + dy]; }; }
                if (k === "lamp") floorLamp(w, x, y, p[6], p[7]);
                else if (k === "tablelamp") { if (w.partAt({ x, y })) floorLamp(w, x, y, "tableglobe", p[7], p[13] || 0); }
                else if (k === "leetstand" || k === "leetstand2") {
                    const row = Parts.parts({ k, x, y, rot: p[5] }), far = row[0], near = row[row.length - 1], fp = FLOOR_PIECES[(p[5] & 1) ? k + "_r" : k];
                    if (fp && w.partAt(far)) { const base = w.S(x, y), im = wallArt(fp.f), X0 = Math.round(base[0]) - fp.ox, Y0 = Math.round(base[1]) - fp.oy;
                        w.sprites.push({ depth: near.x + near.y + .5, ftx: near.x, fty: near.y, draw: () => { for (let j = 0; j < im.h; j++) for (let i = 0; i < im.w; i++) { const q = (j * im.w + i) * 4, A = im.rgba[q + 3]; if (!A) continue; const X = X0 + i, Y = Y0 + j, c = [im.rgba[q], im.rgba[q + 1], im.rgba[q + 2]]; if (A < 255) { pieceTint(X, Y, c, A); continue; } layer.set(X, Y, c); if (X >= 0 && Y >= 0 && X < bw && Y < bh) w.keep[Y * bw + X] = ((c[0] << 16) | (c[1] << 8) | c[2]) + 1; } } }); }
                }
                else if (k === "trophy") {
                    const row = Parts.parts({ k, x, y, rot: p[5] }), far = row[0], turned = !!(p[5] & 1), near = row[row.length - 1];
                    if (w.partAt(far)) { const fp = FLOOR_PIECES[k], base = w.S(x, y), im = wallArt(fp.f), X0 = Math.round(base[0]), Y0 = Math.round(base[1]);
                        w.sprites.push({ depth: near.x + near.y + .5, ftx: near.x, fty: near.y, draw: () => { for (let j = 0; j < im.h; j++) for (let i = 0; i < im.w; i++) { const q = (j * im.w + i) * 4, A = im.rgba[q + 3]; if (!A) continue; const X = turned ? X0 - fp.ox + i : X0 + fp.ox - i, Y = Y0 - fp.oy + j, c = [im.rgba[q], im.rgba[q + 1], im.rgba[q + 2]]; if (A < 255) { pieceTint(X, Y, c, A); continue; } layer.set(X, Y, c); if (X >= 0 && Y >= 0 && X < bw && Y < bh) w.keep[Y * bw + X] = ((c[0] << 16) | (c[1] << 8) | c[2]) + 1; } } }); }
                }
                else if (k === "xmasfir" || k === "xmasfir2" || k === "xmasfir4") {
                    /* the small fir, the giant tree's kind (9 Nov 2026): at Christmas only, its foot at the tile's middle, its lights and star always lit */
                    /* the bigger ones stand at the middle of their tiles: two along x (or y, turned), or two by two */
                    const cx = x + (k === "xmasfir4" || (k === "xmasfir2" && !(p[5] & 1)) ? 1 : .5), cy = y + (k === "xmasfir4" || (k === "xmasfir2" && (p[5] & 1)) ? 1 : .5), fx = Math.ceil(cx) - 1, fy = Math.ceil(cy) - 1;
                    if (xmasOn && w.partAt({ x, y }) && FLOOR_PIECES[k]) { const fp = FLOOR_PIECES[k], base = w.S(cx, cy), im = wallArt(fp.f), li = wallArt(fp.lights), X0 = Math.round(base[0]) - fp.ox, Y0 = Math.round(base[1]) - fp.oy; w.bigTrees.push({ X0, Y0, li, fx, fy, fp, big: false });
                        w.sprites.push({ depth: cx + cy - .5, ftx: fx, fty: fy, draw: () => { for (let j = 0; j < im.h; j++) for (let i = 0; i < im.w; i++) { const q = (j * im.w + i) * 4, lit = li.rgba[q + 3] > 0, src = lit ? li.rgba : im.rgba; if (!src[q + 3]) continue; const X = X0 + i, Y = Y0 + j, c = [src[q], src[q + 1], src[q + 2]]; layer.set(X, Y, c); if (X >= 0 && Y >= 0 && X < bw && Y < bh) { const v = ((c[0] << 16) | (c[1] << 8) | c[2]) + 1; w.keep[Y * bw + X] = lit ? v : 0; w.glowing[Y * bw + X] = lit ? v : 0; } } } }); }
                }
                else if (FLOOR_PIECES[k]) {
                    /* at its own floor's height (w.partAt first): w.z was whatever the last thing left it at, the archway's bug (27 Nov 2026) */
                    if (k === "xmastree" && xmasOn && w.partAt({ x, y })) w.treeGlows.push(w.S(x + .25, y + .25));
                    if (k === "rarecase" && w.partAt({ x, y })) { const lp = w.S(x + .5, y + .5); w.lamps.push({ free: true, tx: x + .5, ty: y + .5, lz: w.z, x: lp[0], y: lp[1] - 30, colour: "#ffe2a8", sign: true }); }
                    if (!(XMAS_K.has(k) && !xmasOn) && w.partAt({ x, y })) { const fp0 = (p[5] & 1) && FLOOR_PIECES[k + "_r"] || FLOOR_PIECES[k], optKey = p[12] || (k !== "rarecase" && fp0.rare0), opt = fp0.opts && optKey && fp0.opts[optKey], fp = opt && opt.ox !== undefined ? { ...fp0, ox: opt.ox, oy: opt.oy } : fp0, flat = k.startsWith("mark_"), base = w.S(x + (flat ? .5 : .25), y + (flat ? .5 : .25)), im = wallArt(opt ? opt.f : fp.f), z = w.z, up = p[13] || 0, X0 = Math.round(base[0]) - fp.ox, Y0 = Math.round(base[1]) - fp.oy - up;   // up: raised off the floor, a present stacked on another (9 Nov 2026, his)
                        w.sprites.push({ depth: x + y + (flat ? -.6 : .5) + up / 1000, ftx: x, fty: y, draw: () => { for (let j = 0; j < im.h; j++) for (let i = 0; i < im.w; i++) { const q = (j * im.w + i) * 4, A = im.rgba[q + 3]; if (!A) continue; const X = (k === "rarecase" || k.startsWith("arcade_")) && (p[5] & 1) ? Math.round(base[0]) + fp.ox - i : X0 + i, Y = Y0 + j, c = [im.rgba[q], im.rgba[q + 1], im.rgba[q + 2]]; if (A < 255) { pieceTint(X, Y, c, A); continue; } layer.set(X, Y, c); if (X >= 0 && Y >= 0 && X < bw && Y < bh) { const v = ((c[0] << 16) | (c[1] << 8) | c[2]) + 1; w.keep[Y * bw + X] = k === "barstool" && STOOL_CUSHION.has(v - 1) ? 0 : v; if (k === "rarecase" && ((c[0] === 186 && c[1] === 206 && c[2] === 220) || (c[0] === 255 && c[1] === 243 && c[2] === 200) || (c[0] === 246 && c[1] === 226 && c[2] === 168))) w.glowing[Y * bw + X] = v; } } } }); }
                }
                else if (k === "statue" && xmasOn && FLOOR_PIECES.bigtree) {
                    /* at Christmas the statue gives way to the giant tree: its foot at the statue's middle, drawn over the sofas round it as the mock-up has it, its lights and star always lit */
                    if (w.partAt({ x, y })) { const fp = FLOOR_PIECES.bigtree, base = w.S(x + 1, y + 1), im = wallArt(fp.f), li = wallArt(fp.lights), X0 = Math.round(base[0]) - fp.ox, Y0 = Math.round(base[1]) - fp.oy; w.bigTrees.push({ X0, Y0, li, fx: x + 1, fy: y + 1, fp, big: true });
                        w.sprites.push({ depth: x + y + 2.6, ftx: x + 1, fty: y + 1, draw: () => { for (let j = 0; j < im.h; j++) for (let i = 0; i < im.w; i++) { const q = (j * im.w + i) * 4, lit = li.rgba[q + 3] > 0, src = lit ? li.rgba : im.rgba; if (!src[q + 3]) continue; const X = X0 + i, Y = Y0 + j, c = [src[q], src[q + 1], src[q + 2]]; layer.set(X, Y, c); if (X >= 0 && Y >= 0 && X < bw && Y < bh) { const v = ((c[0] << 16) | (c[1] << 8) | c[2]) + 1; w.keep[Y * bw + X] = lit ? v : 0; w.glowing[Y * bw + X] = lit ? v : 0; if (Y < Y0 + fp.oy - 120) w.treePx.push(Y * bw + X); w.treeAll.push(Y * bw + X, v - 1, lit ? 1 : 0); } } } }); }
                }
                else if (k === "archway") {
                    /* (27 Nov 2026) built as a real object by render/archway.js, with every archway it joins on this floor (a shared pillar, one wide
                       pillar side by side, corners too). Only a run's start can meet a wall, and only one that's really drawn there: a floor's walls
                       are on its back edges alone, and an edge that looks out over the floor below has none. Drawn a tile at a time, each slice
                       sorted with its own tile, so what stands in front of it covers it (his: it overlapped the furniture in front) */
                    /* n: only as far as it stands on floor (its stored length, len, stays: 28 Nov fixes, item 7) */
                    const all = ((lv.src && lv.src.props) || []).filter(q => q.k === "archway").map(q => { const m = { x: q.x, y: q.y, n: Parts.lengthOf(q), len: Parts.lengthOf(q), alongY: !!((q.rot || 0) & 1) }; m.n = Archway.standing(m, archQ); m.wall = Archway.wallBehind(m, archQ); return m; });
                    /* itself by its start, its way and its length: two archways can start on one pillar, and the second found the first and drew
                       nothing (27 Nov 2026, his: "adding a third/fourth archway coming off a pillar doesn't work, the archway just disappears") */
                    const myY = !!((p[5] || 0) & 1), myN = Parts.lengthOf({ k, len: p[4], rot: p[5] });
                    const me = all.findIndex(q => q.x === x && q.y === y && q.alongY === myY && q.len === myN);
                    /* at its own floor's height: w.z was whatever the last thing drawn left it at, so an archway drew too high, behind the floor
                       (27 Nov 2026, his: it drew fine while placing it, then mostly disappeared) */
                    if (me >= 0 && w.partAt({ x, y })) {
                        const grp = Archway.groups(all).find(g => g.includes(me)), mi = grp.indexOf(me), art = Archway.group(grp.map(i => all[i]));
                        const s0 = w.S(x, y), X0 = Math.round(s0[0] - (x - y) * 16 - art.ox), Y0 = Math.round(s0[1] - (x + y) * 8 - art.oy);
                        art.tiles.forEach(([tx, ty, owner], ti) => {
                            if (owner !== mi || !w.partAt({ x: tx, y: ty })) return;
                            const mine = art.byTile[ti];
                            /* kept as drawn, like every other piece of furniture (w.keep): the room's light was toning it down, so placed it was darker and
                               browner than the Pillar beside it and than while placing it (27 Nov 2026, his) */
                            w.sprites.push({ depth: tx + ty + .5, ftx: tx, fty: ty, draw: () => { for (const [i, j, r, g, b] of mine) { const X = X0 + i, Y = Y0 + j; layer.set(X, Y, [r, g, b]); if (w.keep && X >= 0 && Y >= 0 && X < bw && Y < bh) w.keep[Y * bw + X] = ((r << 16) | (g << 8) | b) + 1; } } });
                        });
                    }
                }
                else if (k === "rope" || k === "roperail") {
                    /* each tile of it takes its own place in the queue, so what stands nearer on another tile still covers it */
                    /* a night rope (p[11]) is drawn here too (14 Nov 2026, his: it was painted live over the finished picture, so a newel post nearer the
                       eye couldn't cover it): strung across in the day and evening pictures, unhooked and hanging from its pole in the night ones. It now
                       goes by the picture's light rather than the Hallway's own clock, his call */
                    const at = (fx, fy) => { w.partAt({ x: Math.floor(fx), y: Math.floor(fy) }); return w.S(fx, fy); }, nightNow = Mname === "night" || Mname === "failing", o0 = { k, x, y, rot: p[5], noCard: p[10], colour: p[7], open: p[15] || undefined };
                    const row = Parts.parts({ k, x, y, len: p[4], rot: p[5] }), art = p[11] && nightNow && !p[15] ? (() => { const a1 = RopeBarrier.pixels({ ...o0, len: row.length, part: "poles" }, at), a2 = RopeBarrier.pixels({ ...o0, len: row.length, part: "hanging" }, at); return { list: [...a1.list, ...a2.list], feet: a1.feet }; })() : RopeBarrier.pixels({ ...o0, len: row.length }, at);
                    row.forEach((q, t) => {
                        if (!w.partAt(q)) return;
                        const foot = art.feet.find(f => f[2] === t), z = w.z, mine = art.list.filter(a => a[3] === t);
                        w.sprites.push({ depth: q.x + q.y + .5, ftx: q.x, fty: q.y, draw: () => {
                            if (foot && w.footShadows) w.footShadows.push([foot[0], foot[1], z]);
                            for (const [X, Y, c] of mine) { layer.set(X, Y, c); if (w.keep && X >= 0 && Y >= 0 && X < bw && Y < bh) w.keep[Y * bw + X] = ((c[0] << 16) | (c[1] << 8) | c[2]) + 1; }
                        } });
                    });
                }
                /* Hallway II (28 Nov 2026): a pillar or ball post in its colours (p[18]), and the lobby's sofas and chairs in the gallery's Hallway II look, drawn from their own sprites in the client's palette 2, untinted */
                else for (const q of partsNow = Parts.parts({ k, x, y, len: p[4], rot: p[5], colours: p[18], ends: p[19] }, GHP && GHP.h2 ? "hallway2" : "")) w.partAt(q) && H.furni(w, q.names, q.x, q.y, { flip: q.flip, dz: k === "statue" || k === "fountain" ? 1.5 : 0, stretch: k === "pillartall" ? tallBy(q.x, q.y, w.z) : 0, keepColour: k.startsWith("gh") || k === "pillar" || k === "pillartall" || k === "ero" || k.startsWith("ero_") || k === "smtable" || k === "ballpost" || k === "shelf" || k === "sofa" || k === "table" || k === "chair", tint: Parts.h2Colours({ k, colours: p[18] }) ? null : k === "ballpost" || ((k === "pillar" || k === "pillartall") && (wayOf(cfg.single || lv.way) || {}).planks) ? floorTint(cfg.single || lv.way) : (k === "sofa" || k === "chair") && GHP && GHP.h2 ? h2SeatTint : (k === "sofa" || k === "chair") && (lv.k !== 0 || (lv.src && lv.src.colour)) ? cushionTint(cfg.single || lv.way) : null });
                if ((k === "pillar" || k === "pillartall") && p[8]) for (const f of p[8]) pillarLight(w, x, y, f, p[7], p[9]);
                if (S0) { w.S = S0; for (let i = from; i < w.sprites.length; i++) w.sprites[i].depth += (hx + hy) * .5; }      // and sorts a half step on
                w.z = P.z;
                for (let i = from; i < w.sprites.length; i++) { const q = w.sprites[i]; q.tx = q.ftx === undefined ? x : q.ftx; q.ty = q.fty === undefined ? y : q.fty; q.furni = true; q.run = partsNow && partsNow.length > 1 ? (partsNow[1].x !== partsNow[0].x ? 1 : 2) : 0; if (k === "statue" || k === "fountain") q.foot = { x0: x - 1, x1: x + 2, y0: y - 1, y1: y + 2 };
                    /* a marking lies flat over all the tiles it covers (half a tile on, if it was placed holding Z), so every part of the floor under it goes down first:
                       judged by its first tile alone, a raised part under the rest of it was drawn after it and covered all but its back edge
                       (29 Nov 2026, his picture: the year marker at Basement 59,-9, a bare plank) */
                    if (k.startsWith("mark_")) { const ts = Parts.tiles({ k, x, y, len: p[4], rot: p[5] }), xs = ts.map(t => t[0]), ys = ts.map(t => t[1]); q.foot = { x0: Math.min(...xs), x1: Math.max(...xs) + 1 + (hx ? 1 : 0), y0: Math.min(...ys), y1: Math.max(...ys) + 1 + (hy ? 1 : 0) }; } }      // Ground's sofas and chairs keep their original red
            }
            w.sprites = here;
            return landingQueue;
        };
        /* How a wall ends where it meets another round a corner. On one height it just runs into it. Between heights they still make a corner: the lower wall runs into the higher, and only the part of the higher wall that stands above the lower keeps its end. */
        const cornerEnd = (carriesOn, meets, otherZ, z) => { if (carriesOn) return { noEnd: true }; if (!meets || otherZ === null) return { noEnd: false }; return z > otherZ ? { noEnd: false, endKeep: z - otherZ + 14 } : { noEnd: true }; };
        const drawPatch = P => {
            signPatch = P; w.z = P.z; w.sprites = []; w.mats = [];
            if (P.notch && P.upLv) {
                /* A stairwell is only ever seen through its opening. Each pixel of it is tested against
                   the floor above: if that floor is in the way, the pixel was never visible. */
                const up = P.upLv;
                if (!up.tileSet) { up.tileSet = new Set(); for (const q of up.patches) if (!q.notch) for (let X = q.x0; X < q.x1; X++) for (let Y = q.y0; Y < q.y1; Y++) up.tileSet.add(X + "," + Y); }
                const raw = Buf.prototype.set, zUp = P.z + Z1;
                layer.set = function (x, y, c) {
                    const rx = x - gx, ry = y - gy + zUp;
                    if (up.tileSet.has(Math.floor((rx + 2 * ry) / 32) + "," + Math.floor((2 * ry - rx) / 32))) return;      // not false: under the floor above it still counts as this wall's (the wall-top tidy reads it)
                    raw.call(layer, x, y, c);
                };
            } else if (P.raised) {
                const raw = Buf.prototype.set;
                layer.set = function (x, y, c) {
                    if (lowWallInFront(x, y, P)) return false;
                    raw.call(layer, x, y, c);
                };
            } else delete layer.set;
            /* note a lower part's walls as they go on: only pixels really painted. A pixel refused above (a lower part's wall in front) still belongs to whatever is there, or the wall climbing small steps lifted that other wall's cap
               with its own columns, a light wedge in the Events Gallery (14 Nov 2026, his) */
            const beforeWalls = Object.prototype.hasOwnProperty.call(layer, "set") ? layer.set : null, ownerId = lv.patches.indexOf(P) + 1;
            /* a wall painted over a piece that keeps its own colours isn't that piece any more: where the wall's colour matched the piece's (the tall
               pillar's dark wood is the dado's own), the recolouring took it for the piece and left raw specks in the dado (28 Nov scan, renderer) */
            if (ownerId) { const was = layer.set; layer.set = function (x, y, c) { if (was.call(layer, x, y, c) === false) return false; if (x >= 0 && y >= 0 && x < bw && y < bh) { wallOwner[y * bw + x] = ownerId; wallPaint[y * bw + x]++; stairPx[y * bw + x] = 0; w.keep[y * bw + x] = 0; } }; }
            /* every pixel of this part's walls as drawn, painted or refused (a nearer wall in front): a wall climbing small steps is lifted from
               these, so what a nearer wall hid at its foot still comes up with it, and goes on only where nothing nearer is (14 Nov 2026, his) */
            const drawn = ownerId && ((lv.src && lv.src.steps) || []).some(st => st.a === (st.axis === "y" ? P.x0 : P.y0)) ? new Map() : null;
            /* a door already standing in the wall line being drawn stays in front of it */
            let wallKey = null; { const was = layer.set; layer.set = function (x, y, c) { if (wallKey && x >= 0 && y >= 0 && x < bw && y < bh && doorPx.get(y * bw + x) === wallKey) return false; const r = was.call(layer, x, y, c); if (portalOn && r !== false && x >= 0 && y >= 0 && x < bw && y < bh) portalPx[y * bw + x] = 1; return r; }; }
            if (drawn) { const was = layer.set; layer.set = function (x, y, c) { if (x >= 0 && y >= 0 && x < bw && y < bh) drawn.set(y * bw + x, [(c[0] << 16) | (c[1] << 8) | c[2], curWall]); return was.call(layer, x, y, c); }; }
            /* walls wherever nothing lies behind, at the height its walls stand at (its lift is the floor's alone) */
            const zWalls = P.z - (P.floorLift || 0); w.z = zWalls;
            /* a floor lowered with "raise the floor only" keeps its walls where they stood, which left a gap between them and the floor
               (14 Nov 2026, his: "Walls with a lowered floor show black areas, and the tunnel doesn't align"): so walls and doorways are drawn
               where they stand, then again at the floor below their foot only, so the panelling reaches down to the floor and the skirting sits on it */
            /* Where a wall carries straight on along its line at another height (the next part's floor is higher or lower), the two runs
               don't each end in a post (14 Nov 2026, his, the Events Gallery: posts left notches in the cap of a wall climbing small steps,
               and a lowered floor's wall stopped dead beside its neighbour). Joined by small steps, or standing at one height, the wall is
               one wall: no post either side. Otherwise the lower runs into the higher, which keeps only the part of its post above the lower,
               as round a corner (cornerEnd). Says nothing (an empty object) where no wall carries on. start: the run's first tile is `at`,
               the other wall's last is at - 1; end: the run stops before `at`, the other wall's first tile. */
            const lineEnd = (axis, line, at, start) => {
                const t = start ? at - 1 : at, X = axis === "x" ? t : line, Y = axis === "x" ? line : t;
                if (!(axis === "x" ? backWall(X, Y) : sideWall(X, Y)) || (axis === "x" ? backWall(X, Y, P.z) : sideWall(X, Y, P.z))) return {};
                const Q = tileAt(X, Y), other = Q.z - (Q.floorLift || 0), mine = P.z - (P.floorLift || 0);
                const joined = other === mine || ((lv.src && lv.src.steps) || []).some(st => st.axis === axis && st.a === line && st.line === at);
                if (start) return { noStart: joined || mine < other };
                return joined || mine < other ? { noEnd: true } : { noEnd: false, endKeep: mine - other + 14 };
            };
            /* portals: "all", or "arch"; the inside goes where the wall stands and again at the floor, so it reaches both */
            const wallsAt = (z, portals = "all") => { w.z = z;
                let run = null;
                for (let X = P.x0; X <= P.x1; X++) { const open = X < P.x1 && !has.has(X + "," + (P.y0 - 1)) && !holes.has(X + "," + (P.y0 - 1)) && !P.noBack && (P.notch || !airBelow(X, P.y0 - 1) || doorEdge("x", X, P.y0) || shown("x", P.y0, X)); if (open && run === null) run = X; if (!open && run !== null) { const r0 = run, X1 = X; wallKey = "x|" + P.y0; tagged(() => H.wallRunX(w, r0, X1, P.y0, { ...cornerEnd(backWall(X1, P.y0, P.z), sideWall(X1, P.y0 - 1), wallZAt(X1, P.y0 - 1), zWalls), ...lineEnd("x", P.y0, X1, false), noStart: backWall(r0 - 1, P.y0, P.z) || lineEnd("x", P.y0, r0, true).noStart, col: colOf("x", P.y0), ...halfOf("x", P.y0) })); run = null; } }
                run = null;
                for (let Y = P.y0; Y <= P.y1; Y++) { const open = Y < P.y1 && !has.has((P.x0 - 1) + "," + Y) && !holes.has((P.x0 - 1) + "," + Y) && (P.notch || !airBelow(P.x0 - 1, Y) || doorEdge("y", P.x0, Y) || shown("y", P.x0, Y)); if (open && run === null) run = Y; if (!open && run !== null) { const r0 = run, Y1 = Y; wallKey = "y|" + P.x0; tagged(() => H.wallRunY(w, P.x0, r0, Y1, { ...cornerEnd(sideWall(P.x0, Y1, P.z), backWall(P.x0 - 1, Y1), wallZAt(P.x0 - 1, Y1), zWalls), ...lineEnd("y", P.x0, Y1, false), noStart: sideWall(P.x0, r0 - 1, P.z) || lineEnd("y", P.x0, r0, true).noStart, col: colOf("y", P.x0), ...halfOf("y", P.x0) })); run = null; } }
                wallKey = null; portalOn = true;
                if (portals) for (const q of (lv.portals || [])) { if (tileOf.get(q.axis === "x" ? q.at + "," + q.line : q.line + "," + q.at) === P && (q.axis === "x" ? P.y0 === q.line : P.x0 === q.line) /* on its wall, never over a floor (10 Nov scan b, renderer 7) */) { const kind = q.tunnel ? "tunnel" : q.theatre, zs = w.z;
                    /* A doorway on a floor lowered under its walls (or raised above them) stands on its floor, all of it, as it does where floor and
                       wall are level: its inside and its surround together, so its floor meets the floor in front and its soffit meets its arch; only
                       the wall round it stays where the wall stands, drawn first as a plain stretch of wall (28 Nov 2026, his: the gallery's tunnel,
                       its inside drawn twice 8px apart, a stepped notch in its left wall). The wall's second drawing, down at the floor (below its
                       foot only), draws the surround there again. Not a Theatredrome, whose pieces are its own. */
                    const apart = P.z !== zs && portals !== "arch" && kind !== true;
                    if (portals !== "arch") { w.z = apart ? P.z : zs; drawPortal(w, q.axis, q.line, q.at, "alcove", kind); if (P.z !== zs && !apart) { w.z = P.z; drawPortal(w, q.axis, q.line, q.at, "alcove", kind); } w.z = zs; }
                    if (apart) {
                        const yAt = z => { w.z = z; return (q.axis === "x" ? w.S(q.at, q.line) : w.S(q.line, q.at))[1]; }, dy = yAt(P.z) - yAt(zs), ph = ((q.at % 8) + 8) % 8;
                        const archArt = kind === "tunnel" ? tunnelArt(ph, q.axis, "arch") : portalArt(ph)[q.axis].arch;
                        w.z = zs; drawPortal(w, q.axis, q.line, q.at, "plain", kind, false, { art: archArt, dy });
                        w.z = P.z; drawPortal(w, q.axis, q.line, q.at, "arch", kind, true); w.z = zs;
                    } else drawPortal(w, q.axis, q.line, q.at, "arch", kind); } }
                portalOn = false;
            };
            wallsAt(zWalls);
            /* the pixels of the lowered floor's second drawing (its panelling's foot and skirting, down at the floor) */
            const lowCopy = new Set();
            if ((P.floorLift || 0) < 0) {
                const o0 = (w.z = zWalls, w.S(P.x0, P.y0)), foot = x => o0[1] + Math.abs(x - o0[0]) / 2 - 24;
                const under = Object.prototype.hasOwnProperty.call(layer, "set") ? layer.set : null;
                layer.set = function (x, y, c) { if (y < foot(x)) return false; const r = under ? under.call(layer, x, y, c) : Buf.prototype.set.call(layer, x, y, c); if (r !== false && x >= 0 && y >= 0 && x < bw && y < bh) lowCopy.add(y * bw + x); return r; };
                wallsAt(P.z, "arch");
                if (under) layer.set = under; else delete layer.set;
            }
            w.z = P.z;
            /* A wall running alongside small steps climbs with them, panelling, paper and cap together, so it flows from the lower floor's wall into the higher one's instead of jumping.
               Each column of it moves up by how far the steps have climbed there; the steps, drawn after, cover what's left at its foot. */
            for (const st of ((lv.src && lv.src.steps) || [])) {
                const alongY = st.axis === "y"; if (st.a !== (alongY ? P.x0 : P.y0)) continue;
                const backZ = alongY ? zAt(st.a, st.line - 1) : zAt(st.line - 1, st.a), nearZ = alongY ? zAt(st.a, st.line) : zAt(st.line, st.a), toYou = st.dir === "front"; if (backZ === null || nearZ === null) continue;
                const hi = toYou ? nearZ : backZ, lo = toYou ? backZ : nearZ; if (hi <= lo || P.z !== lo || (cut !== null && hi > cut)) continue;
                /* the walls climb only by what their own floors' walls differ by: a floor raised with "raise the floor only" keeps its walls
                   where they were, so steps up onto it leave the wall level (10 Nov 2026, his: the walls still slanted at the steps) */
                const wallZ = (X, Y) => { const Q = tileAt(X, Y); return Q ? Q.z - (Q.floorLift || 0) : null; }, wBack = alongY ? wallZ(st.a, st.line - 1) : wallZ(st.line - 1, st.a), wNear = alongY ? wallZ(st.a, st.line) : wallZ(st.line, st.a);
                const wallRise = (toYou ? wNear : wBack) - (toYou ? wBack : wNear), share = Math.max(0, Math.min(1, wallRise / (hi - lo)));
                /* A lowered floor's skirting, drawn again down at its floor, climbs the steps up to the next floor's skirting too, though its wall
                   stands level: it stepped up at the top of the flight instead (14 Nov 2026, his, the Events Gallery). copyAll: how much more it
                   climbs than the wall does, at the top. */
                const copyAll = (P.floorLift || 0) < 0 && lowCopy.size ? Math.max(0, Math.min(hi - lo, -P.floorLift + share * (hi - lo)) - share * (hi - lo)) : 0; if (share <= 0 && copyAll <= 0) continue;
                const reach = Math.round((hi - lo) / STEP_R) * STEP_D, from = toYou ? st.line - reach : st.line, rate = STEP_R / STEP_D, d0 = alongY ? P.y0 : P.x0, d1 = alongY ? P.y1 : P.x1;
                /* The wall's own lines already fall a row every 2 columns; rounding the climb separately added steps of its own on top, so the
                   rail, the dado and the cap wobbled up the flight (13 Nov 2026, his, the Events Gallery). The two are rounded together instead,
                   so the climbing line is one even staircase: each column's own row is read from the wall's foot as drawn, and the phase of the
                   wall's 2:1 line from the highest of them (a column's foot is floor(8d + phase)). */
                /* Where the wall turns a corner part way down the flight, its climb ends there, so its rail and dado meet the next wall's
                   at the corner (13 Nov 2026, his): one straight climb from the top of the flight, or the corner, to the foot, or the corner. */
                const onWall = X => alongY ? sideWall(st.a, X) : backWall(X, st.a);
                let ws = Math.floor(from), we = Math.ceil(from + reach);
                for (let X = Math.floor(from); X < Math.ceil(from + reach); X++) if (!onWall(X)) { if (X + .5 < from + reach / 2) ws = X + 1; else { we = X; break; } }
                const top = toYou ? Math.min(from + reach, we) : Math.max(from, ws), foot0 = toYou ? Math.max(from, ws) : Math.min(from + reach, we), span = Math.abs(top - foot0);
                const cols = [];
                for (let k = 0; k <= Math.ceil(reach * 16); k++) {
                    /* d1 itself too (16 Nov 2026, his: Floor 2 147,-28, "the part of the wall that is slanted along the small steps doesn't then meet
                       up cleanly"): where the wall turns an outer corner at the patch's end, the corner's own column stands at d1, and left out it
                       stayed down at the lower floor while the rest climbed: wallpaper down the corner to 12 rows under the dado, a pale streak in the
                       panelling. Only this wall's own pixels are ever moved, so a column at d1 that isn't its own is left as it is. */
                    const d = from + k / 16; if (d < d0 || d > d1) continue;
                    const frac = span > 0 ? Math.max(0, Math.min(1, (toYou ? d - foot0 : foot0 - d) / span)) : 0, exact = share * (hi - lo) * frac, exactC = copyAll * frac; if (exact <= 0 && exactC <= 0) continue;
                    const sx = Math.round((alongY ? st.a - d : d - st.a) * 16) + gx, foot = Math.round((d + st.a) * 8) + gy - zWalls; if (sx < 0 || sx >= bw) continue;
                    let low = null; for (let y = Math.min(bh - 1, foot + 4); y >= Math.max(0, foot - 8); y--) if (drawn ? drawn.has(y * bw + sx) : wallOwner[y * bw + sx] === ownerId) { low = y; break; }
                    cols.push({ d, exact, exactC, sx, foot, low });
                }
                const known = cols.filter(c => c.low !== null), phase = known.length ? Math.max(...known.map(c => c.low - 8 * c.d)) : null;
                for (const { exactC, sx, foot } of cols) {
                    const liftC = Math.round(exactC); if (liftC <= 0) continue;
                    for (let y = Math.max(liftC, foot - 40); y <= Math.min(bh - 1, foot - P.floorLift + 4); y++) {
                        const i = y * bw + sx; if (!lowCopy.has(i)) continue;
                        const j = (y - liftC) * bw + sx; lowCopy.add(j);
                        layer.d[j * 4] = layer.d[i * 4]; layer.d[j * 4 + 1] = layer.d[i * 4 + 1]; layer.d[j * 4 + 2] = layer.d[i * 4 + 2];
                        wallOwner[j] = ownerId; wallPaint[j]++; if (wallTag) { wallTag[j] = wallTag[i]; wallC[j] = wallC[i]; } if (drawn && drawn.has(i)) drawn.set(j, drawn.get(i));
                    }
                }
                for (const { d, exact, sx, foot, low } of cols) {
                    if (exact <= 0) continue;
                    const lift = phase === null || low === null ? Math.round(exact) : low - Math.round(8 * d + phase - .5 + 1e-6 - exact); if (lift <= 0) continue;
                    for (let y = Math.max(lift, foot - Z1 - 20); y <= Math.min(bh - 1, foot + 2); y++) {
                        const i = y * bw + sx, q = drawn && drawn.get(i); if (drawn ? !q : wallOwner[i] !== ownerId) continue;
                        const j = (y - lift) * bw + sx;
                        if (q) { const ok = layer.set(sx, y - lift, [q[0] >> 16, (q[0] >> 8) & 255, q[0] & 255]) !== false; drawn.set(j, q); if (ok && wallTag) { wallTag[j] = q[1]; wallC[j] = q[0]; } continue; }
                        layer.d[j * 4] = layer.d[i * 4]; layer.d[j * 4 + 1] = layer.d[i * 4 + 1]; layer.d[j * 4 + 2] = layer.d[i * 4 + 2];
                        wallOwner[j] = ownerId; wallPaint[j]++; if (wallTag) { wallTag[j] = wallTag[i]; wallC[j] = wallC[i]; }
                    }
                }
            }
            if (ownerId) { if (beforeWalls && !wallTag) layer.set = beforeWalls; else if (!wallTag) delete layer.set; else { const wrapped = layer.set; layer.set = beforeWalls || Buf.prototype.set; void wrapped; } }
            /* doors, sconces */
            const zn = w.z;
            const inReach = (x, y, m) => { const sx = (x - y) * 16 + gx, sy = (x + y) * 8 + gy - zn; return sx > -m && sx < bw + m && sy > -m && sy < bh + m; };
            if (P.blank) { for (let X = Math.ceil(P.x0 / 16) * 16 + 4; X < P.x1 - 4; X += 16) { if (inReach(X, P.y0, 340)) { H.door(w, X, P.y0, {}); lampNoted(() => H.lamp(w, X + 6, P.y0, { dead: X % 48 !== 4 })); } } }
            for (const it of (P.dn || [])) {
                const [axis, at2] = it.d;
                if (!(axis === "x" ? inReach(at2, P.y0, 340) : inReach(P.x0, at2, 340))) continue;
                const hover = !!it.name && cfg.hover === it.name, open = !!it.name && cfg.open === it.name;
                /* A door in a retaining wall: drawn after that wall, with what stands on the floor, so the higher floor behind doesn't paint over it. */
                const behindZ = axis === "x" ? zAt(at2, P.y0 - 1) : zAt(P.x0 - 1, at2 - 1);
                if (behindZ !== null && cut !== null && behindZ > cut) continue;
                if (behindZ !== null && behindZ > P.z) {
                    const a = axis === "x" ? at2 : at2 - 2, zHere = P.z, tileLine = axis === "x" ? P.y0 : P.x0;
                    (P.raised ? w.sprites : (lv.later = lv.later || [])).push({ depth: (axis === "x" ? at2 + P.y0 : P.x0 + at2) + .3, tx: axis === "x" ? a : tileLine, ty: axis === "x" ? tileLine : a, draw: () => {
                        const zs = w.z; w.z = zHere;
                        if (axis === "x") doorOrBook(w, at2, tileLine, { hover, open }, it);
                        else doorOrBook(w, tileLine, at2, { mapY: true, hover, open }, it);
                        w.z = zs;
                    } });
                    if (it.name) { if (axis === "x") signs.push({ s: w.WX(at2 + 1, P.y0, 0, 71), name: it.name, hover, sign: { v: 7, ...it.sign } }); else signs.push({ s: w.WY(P.x0, at2 - 1, 0, 71), name: it.name, alongY: true, hover, sign: { v: 7, ...it.sign } }); }
                    continue;
                }
                if (axis === "x") { doorOrBook(w, at2, P.y0, { hover, open }, it); if (it.name) { const s = w.WX(at2 + 1, P.y0, 0, 71); signs.push({ s, name: it.name, hover, sign: { v: 7, ...it.sign } }); } }
                else { doorOrBook(w, P.x0, at2, { mapY: true, hover, open }, it); if (it.name) { const s = w.WY(P.x0, at2 - 1, 0, 71); signs.push({ s, name: it.name, alongY: true, hover, sign: { v: 7, ...it.sign } }); } }
            }
            /* Christmas garlands (render/garland.js), baked in so walls and furniture in front cover them as they do a picture (9 Nov, his).
               The whole run's pixels are worked out once, from each tile's wall top: the floor's own wall, or higher where it goes on up to
               a raised floor above (as the "fill" further down draws it), so the garland climbs where the wall does. */
            if (xmasOn) for (const { g, t } of (P.gar || [])) {
                if (!garlandMemo.has(g)) {
                    const cell = (x, y) => Math.floor(x / 2) + "," + Math.floor(y / 2), EDGE = 13;
                    /* the floor above's height over tile tt of this wall, where it covers it (null: open above, or a half wall) */
                    const upAt = tt => { const X = g.axis === "x" ? tt : g.line, Y = g.axis === "x" ? g.line : tt, key = g.axis + "|" + g.line + "|" + tt; if (!aboveLv || halfSet.has(key)) return null;
                        const A = g.axis === "x" ? [X, Y - 1] : [X - 1, Y], cov = aboveCells.has(cell(A[0], A[1])) ? A : aboveCells.has(cell(X, Y)) ? [X, Y] : null;
                        return cov ? aboveLv.src.k * Z1 + (((aboveLv.src.rise || {})[cell(cov[0], cov[1])]) || 0) : null; };
                    /* the entrance's stretch has no wall of its own, but the arch's piece is wall above the arch: room enough there for the garland
                       and its baubles (they hang GAR_HANG under its top), and it carries on across (9 Nov 2026, his) */
                    const GAR_HANG = 18, archOver = (X, Y) => { for (const q of (lv.portals || [])) { if (q.theatre || q.axis !== g.axis || q.line !== g.line) continue; const k = (g.axis === "x" ? X : Y) - q.at; if (k >= 0 && k < 8) return portalArchTop(q.axis, q.at, k, w.wallTop); } return null; };
                    const topOf = tt => { const X = g.axis === "x" ? tt : g.line, Y = g.axis === "x" ? g.line : tt, key = g.axis + "|" + g.line + "|" + tt, Q = tileAt(X, Y); if (!Q) return null;
                        /* only where a wall is drawn: not along a drop between floor heights, where the rope would float a whole wall up, unseen (9 Nov scan, renderer 2) */
                        if (!(g.axis === "x" ? backWall(X, Y) : sideWall(X, Y))) return null;
                        const arch = noneSet.has(key) ? archOver(X, Y) : null; if (noneSet.has(key) && arch === null) return null;
                        const own = Q.z - (Q.floorLift || 0) + (halfSet.has(key) ? 48 : w.wallTop), up = upAt(tt);
                        /* under a floor above, the top is that floor's underside, higher or lower than a wall's own (a lowered floor above hangs lower) */
                        const top = up !== null ? up - EDGE : own;
                        return arch !== null && top - (arch + Q.z) < GAR_HANG ? null : top; };
                    const tops = []; for (let tt = g.a; tt < g.b; tt++) tops.push(topOf(tt));
                    /* Where the floor above changes height, its edge doesn't step: it slopes, down a flight of small steps or as the moulding's wedge
                       into the lower part (as drawn below, "small steps" and "uneven"), so the rope's height at each join is taken from that slope,
                       not from the lower of the two tiles, or it dropped a tile early and hung well under the edge (9 Nov 2026, his: "garlands still
                       aren't following the top edge of walls properly when the floor is raised") */
                    const under = tt => tt >= g.a && tt < g.b && tops[tt - g.a] !== null && upAt(tt) !== null ? upAt(tt) - EDGE : null;
                    const edges = []; for (let e = 0; e <= tops.length; e++) {
                        const p = g.a + e, a = under(p - 1), b = under(p); if (a === null && b === null) { edges.push(null); continue; }
                        let r = a === null ? b : b === null ? a : Math.min(a, b);
                        for (let J = p - 4; J <= p + 4; J++) {
                            const l = under(J - 1), h = under(J); if (l === null || h === null || l === h) continue;
                            const hi = Math.max(l, h), lo = Math.min(l, h), t = l < h ? J - p : p - J; if (t < 0) continue;
                            const st = ((aboveLv.src && aboveLv.src.steps) || []).find(s => s.axis === g.axis && s.b === g.line && s.line === J);
                            let v;
                            if (st) v = stepEdgeZ(t, hi, lo, Math.round((hi - lo) / STEP_R) * STEP_D);
                            else { const Lt = Math.min(48, Math.max(24, (hi - lo) * 3)) / 16; v = t < Lt ? lo + (hi - lo) * (1 - t / Lt) : lo; }
                            r = Math.max(r, v);
                        }
                        /* never above an open-topped wall's own top beside it */
                        for (const tt of [p - 1, p]) if (under(tt) === null && tt >= g.a && tt < g.b && tops[tt - g.a] !== null) r = Math.min(r, tops[tt - g.a]);
                        edges.push(r);
                    }
                    garlandMemo.set(g, new Map(Garland.pixels(g, tops, (x, y, z) => { const zs = w.z; w.z = z; const s = w.S(x, y); w.z = zs; return s; }, cfg.map && cfg.map.baubles, edges).map(q => [q.t, q.px])));
                }
                const px = garlandMemo.get(g).get(t); if (!px) continue;
                const at = t + .5; if (!(g.axis === "x" ? inReach(at, P.y0, 340) : inReach(P.x0, at, 340))) continue;
                w.afterAll.push({ zHere: P.z, depth: (g.axis === "x" ? at + P.y0 : P.x0 + at) + .35, tx: g.axis === "x" ? t : P.x0, ty: g.axis === "x" ? P.y0 : t, axis: g.axis, line: g.axis === "x" ? P.y0 : P.x0, out: 0, garland: true,
                    draw: () => { for (const [X, Y, c] of px) { layer.set(X, Y, c); if (X >= 0 && Y >= 0 && X < bw && Y < bh) { w.keep[Y * bw + X] = ((c[0] << 16) | (c[1] << 8) | c[2]) + 1; w.garPx.add(Y * bw + X); } } } });
            }
            for (const it of (P.wi || [])) {
                const def = WALL_ITEM.get(it.k); if (!def) continue;
                if (def.xmas && !xmasOn) continue;
                if (it.k === "i_window") { const zw = P.z, wide = it.w || 52, b0 = it.b || 0, top0 = it.top || 78, flip = it.axis === "x", one = () => { const zs = w.z; w.z = zw; const start = it.at - wide / 32, s0 = flip ? w.S(start, it.line) : w.S(it.line, start); w.z = zs; const a0 = Math.round(s0[0]), a1 = Math.round(s0[1]) - 6, view = wallArt("i_view_" + (xmasOn && cfg.light ? "snow_" : "") + (Mname === "day" ? "day" : Mname === "night" || Mname === "failing" ? "night" : Mname === "dawn" ? "dawn" : "dusk") + ".png"), H2 = top0 - b0, place = HallWindow.PLACES[it.view] || HallWindow.placeFor(a0 - w.ox, a1 - w.oy, wide, H2), offx = place[0] - wide / 2, offy = place[1] - H2 / 2, Y0 = a1 + wide / 2 - top0;
                        /* looking out: the picture stays upright, only its outline follows the wall */
                        for (let u = 0; u < wide; u++) { for (let v = 0; v < H2; v++) { const sxm = a0 - wide + u, sy = Y0 - Math.floor(u / 2) + v, X = flip ? 2 * a0 - sxm - 1 : sxm, sxv = Math.max(0, Math.min(view.w - 1, Math.round(u + offx))), syv = Math.max(0, Math.min(view.h - 1, Math.round(sy - Y0 + offy))), q = (syv * view.w + sxv) * 4; let c = [view.rgba[q], view.rgba[q + 1], view.rgba[q + 2]]; c = c.map((n, k) => n * .88 + [200, 225, 240][k] * .12); const slant = u - (H2 - v) * .34; for (const [o, sw] of [[.2, 7], [.34, 3], [.72, 5]]) { const x0 = wide * o; if (slant >= x0 && slant < x0 + sw) { c = c.map(n => n * .8 + 255 * .2); break; } } c = c.map(n => Math.round(Math.min(255, n))); layer.set(X, sy, c); if (X >= 0 && sy >= 0 && X < bw && sy < bh) { const n = ((c[0] << 16) | (c[1] << 8) | c[2]) + 1; w.keep[sy * bw + X] = n; w.glowing[sy * bw + X] = n; } } }
                        const fr = HallWindow.art(wide, b0, top0); for (let j = 0; j < fr.h; j++) for (let i = 0; i < fr.w; i++) { const q = (j * fr.w + i) * 4; if (fr.rgba[q + 3] < 128) continue; const sx = a0 - fr.ox + i, X = flip ? 2 * a0 - sx - 1 : sx, Y = a1 - fr.oy + j, c = [fr.rgba[q], fr.rgba[q + 1], fr.rgba[q + 2]]; layer.set(X, Y, c); if (X >= 0 && Y >= 0 && X < bw && Y < bh) { w.keep[Y * bw + X] = ((c[0] << 16) | (c[1] << 8) | c[2]) + 1; if (w.glowing[Y * bw + X]) w.glowing[Y * bw + X] = 0; } }
                        if (Mname === "day") w.sunWins.push({ a0, a1, W: wide, b: b0, top: top0, flip, z: zw, line: it.line, start }); };
                    const behind0 = it.axis === "x" ? zAt(Math.floor(it.at), P.y0 - 1) : zAt(P.x0 - 1, Math.floor(it.at - 1)), onDrop0 = behind0 !== null && behind0 > P.z; if (onDrop0) continue; if (it.axis === "x" ? inReach(it.at, P.y0, 340) : inReach(P.x0, it.at, 340)) w.afterAll.push({ zHere: P.z, depth: (it.axis === "x" ? it.at + P.y0 : P.x0 + it.at) + .35, tx: it.axis === "x" ? Math.floor(it.at) : P.x0, ty: it.axis === "x" ? P.y0 : Math.floor(it.at), draw: one, hang: it.axis + (it.axis === "x" ? P.y0 : P.x0) }); continue; }
                if (!(it.axis === "x" ? inReach(it.at, P.y0, 340) : inReach(P.x0, it.at, 340))) continue;
                const behind = it.axis === "x" ? zAt(Math.floor(it.at), P.y0 - 1) : zAt(P.x0 - 1, Math.floor(it.at - 1)), onDrop = behind !== null && behind > P.z;
                if (onDrop && cut !== null && behind > cut) continue;
                const zHere = P.z - (P.floorLift || 0), one = () => {
                    const zs = w.z; w.z = zHere;
                    const base = it.axis === "x" ? w.S(it.at, it.line) : w.S(it.line, it.at), base0 = base, cx = Math.round(base[0]), cy = Math.round(base[1] - (def.locked || it.h === undefined ? (def.h || 100) : it.h));
                    w.z = zs;
                    const litNow = !!def.lit && !M.off;
                    /* the Lost Property sign is the same sign with its own words, so it has his new board and pole too (14 Nov 2026, his) */
                    if (it.k === "i_custsign" || it.k === "i_lpsign") { const sg = it.k === "i_lpsign" ? { text: "Lost|Property", axis: it.axis } : it, key = JSON.stringify([sg.text, sg.arrow, sg.arrowSame, sg.oneLine, sg.axis]); let art = customSignMemo.get(key); if (!art) { art = customSign(sg, sg.axis === "x"); customSignMemo.set(key, art); if (customSignMemo.size > 200) customSignMemo.delete(customSignMemo.keys().next().value); }
                        const flip = it.axis === "x"; for (let j = 0; j < art.h; j++) for (let i = 0; i < art.w; i++) { const q = (j * art.w + i) * 4; if (art.rgba[q + 3] < 128) continue; const X = flip ? cx - (i - art.ax) : cx + (i - art.ax), Y = cy + (j - art.ay) - (it.k === "i_lpsign" ? LP_SIGN_UP : 12); layer.set(X, Y, [art.rgba[q], art.rgba[q + 1], art.rgba[q + 2]]); if (X >= 0 && Y >= 0 && X < bw && Y < bh) w.keep[Y * bw + X] = ((art.rgba[q] << 16) | (art.rgba[q + 1] << 8) | art.rgba[q + 2]) + 1; }
                        /* 12 up: its bracket meets the wall where the editor's stand-in does (8 Nov: they were 12px apart, so under a ledge it vanished into the floor above) */
                        return; }
                    /* a scribble: the pen laid over the wall as a tint (scrawlPixels) */
                    if (it.k === "i_scrawl") { const s = scrawlPixels(it); for (const [dx, dy, a] of s.pts) pieceTint(cx + dx, cy + dy, s.c, 1 + Math.round(a * 100)); return; }
                    if (it.k === "i_garland" && def.spots) { const BAUB = { red: ["c8352a", "ff8a78", "7a1b16"], gold: ["d6ad56", "fff4c8", "86601f"], blue: ["3a7ad6", "a8d0ff", "1f4a90"], silver: ["c9cdd4", "ffffff", "7a808a"], purple: ["8a3ac8", "d0a0ff", "4e1f7a"], pink: ["e0568c", "ffb0cc", "8a2450"], teal: ["2aa8a0", "a0f0e8", "146a64"] }, hx = s => [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)], chosen = ((cfg.map && cfg.map.baubles) || Object.keys(BAUB)).filter(n => BAUB[n]), use = chosen.length ? chosen : Object.keys(BAUB), lay = (it.axis === "x" ? def.x : def.y).layers[0], ROW = ["..c..", ".KKK.", "KHGGK", "KGGGK", "KGGDK", ".KKK."], iw = wallArt(lay.f).w; (() => def.spots.forEach((q, n) => { const B = BAUB[use[n % use.length]], X = cx + lay.x + (lay.flip ? iw - 1 - q[0] : q[0]) - 2, Y = cy + lay.y + q[1]; ROW.forEach((r, j) => { for (let u = 0; u < 5; u++) { const ch = r[u]; if (ch === ".") continue; layer.set(X + u, Y + j, ch === "K" ? [0, 0, 0] : ch === "c" ? hx("d6ad56") : ch === "H" ? hx(B[1]) : ch === "D" ? hx(B[2]) : hx(B[0])); } }); }))(); }
                    for (const l of (it.axis === "x" ? def.x : def.y).layers) {
                        const im = wallArt(litNow && l.litF ? l.litF : l.f), glowPx = litNow && l.litF && def.kind === "gallery" ? litGlow(l.f, l.litF) : null;
                        for (let j = 0; j < im.h; j++) for (let i = 0; i < im.w; i++) {
                            const q = (j * im.w + i) * 4, A = im.rgba[q + 3]; if (def.tell ? !A : A < 128) continue;
                            const X = cx + l.x + (l.flip ? im.w - 1 - i : i), Y = cy + l.y + j, c = [im.rgba[q], im.rgba[q + 1], im.rgba[q + 2]];
                            if (def.tell && A < 255) { pieceTint(X, Y, c, A); continue; }
                            layer.set(X, Y, c);
                            if (X >= 0 && Y >= 0 && X < bw && Y < bh) { const v = ((c[0] << 16) | (c[1] << 8) | c[2]) + 1; w.keep[Y * bw + X] = v; if (litNow && (glowsAfterDark(c) || (glowPx && glowPx[j * im.w + i]))) w.glowing[Y * bw + X] = v; }
                        }
                    }
                    if (litNow) { const g = def.lit.at, flip = it.axis === "x", gu = flip ? -(g[0] - g[1]) : g[0] - g[1], gv = (g[0] + g[1]) / 2 - g[2]; w.lamps.push({ x: Math.round(base0[0] + gu), y: Math.round(base0[1] + gv), tx: it.axis === "x" ? it.at : P.x0, ty: it.axis === "x" ? P.y0 : it.at, i: w.lamps.length, colour: def.lit.colour, axisY: it.axis !== "x", lz: zHere, sign: true }); }
                };
                /* the Events Gallery's pieces go on after every wall, as the Hallway's own pictures do: drawn with their own part's walls, the next
                   part's wall (a floor height changes there, so it's a part of its own) painted over them (14 Nov 2026, his: "A lot of wall items in
                   the events gallery are getting clipped by the wall piece next to them") */
                if (def.tell || def.kind === "gallery") w.afterAll.push({ zHere: def.tell ? P.z : zHere, depth: (it.axis === "x" ? it.at + P.y0 : P.x0 + it.at) + .35, tx: it.axis === "x" ? Math.floor(it.at) : P.x0, ty: it.axis === "x" ? P.y0 : Math.floor(it.at), draw: one, axis: it.axis, line: it.axis === "x" ? P.y0 : P.x0, out: def.out || 0 }); else if (onDrop) (P.raised ? w.sprites : (lv.later = lv.later || [])).push({ depth: (it.axis === "x" ? it.at + P.y0 : P.x0 + it.at) + .35, tx: it.axis === "x" ? Math.floor(it.at) : P.x0, ty: it.axis === "x" ? P.y0 : Math.floor(it.at), draw: one }); else one();
            }
            for (const [axis, at2, lc, style, lampHigh] of (P.l || [])) {
                if (!(axis === "x" ? inReach(at2, P.y0, 340) : inReach(P.x0, at2, 340))) continue;
                const behind = axis === "x" ? zAt(Math.floor(at2), P.y0 - 1) : zAt(P.x0 - 1, Math.floor(at2 - 1)), onDrop = behind !== null && behind > P.z;
                if (onDrop && cut !== null && behind > cut) continue;
                const zHere = P.z - (P.floorLift || 0), tileX = axis === "x" ? at2 : P.x0, tileY = axis === "x" ? P.y0 : at2;
                const dead = !lc && !M.off && Mname === "failing" && !M.lamp(lampKey(tileX, tileY));
                const one = () => {
                    const usualH = w.lampH, zs = w.z; w.z = zHere; if (lampHigh !== undefined) w.lampH = lampHigh;
                    if (style === "globe") {
                        const h0 = w.lampH === undefined ? 66 : w.lampH, at = (u, h) => axis === "x" ? w.WX(at2, P.y0, u, h0 + h) : w.WY(P.x0, at2, u, h0 + h);
                        lampNoted(() => smallGlobe(w, at, axis === "x" ? -1 : 1, { colour: lc, dead }));
                        const q = at(0, 4); w.lamps.push({ x: q[0], y: q[1], tx: tileX, ty: tileY, i: w.lamps.length, colour: lc, axisY: axis !== "x", dead });
                    } else if (axis === "x") lampNoted(() => H.lamp(w, at2, P.y0, { colour: lc, dead }));
                    else { lampNoted(() => H.lamp(w, P.x0, at2, { mapY: true, colour: lc, dead })); w.lamps[w.lamps.length - 1].axisY = true; }
                    w.lamps[w.lamps.length - 1].lz = zHere;
                    w.lampH = usualH; w.z = zs;
                };
                if (onDrop) (P.raised ? w.sprites : (lv.later = lv.later || [])).push({ depth: tileX + tileY + .35, tx: Math.floor(tileX), ty: Math.floor(tileY), draw: one }); else one();
            }
            for (const l of w.lamps) if (l.lz === undefined) l.lz = w.z;
            /* floor */
            const zf = w.z;
            for (let Y = P.y0; Y < P.y1; Y++) for (let X = P.x0; X < P.x1; X++) {
                const fsx = (X - Y) * 16 + gx, fsy = (X + Y) * 8 + gy - zf;
                if (fsx < -34 || fsx > bw + 34 || fsy < -18 || fsy > bh + 2) continue;
                let smp;
                const plainS0 = GHP ? (dx, dy) => ghStoneAt(X, Y, dx, dy, (a, b) => has.has(a + "," + b)) : (wayOf(cfg.single || lv.way) || {}).planks ? (dx, dy) => plankAt(X, Y, dx, dy) : (dx, dy) => modPx(plain, false, 2 + m4(X), 2 + m4(Y), dx, dy);
                const plainS = GHP || (wayOf(cfg.single || lv.way) || {}).planks ? plainS0 : morphed(lv, X, Y, plainS0);
                const med = (P.medal && [{ x: P.medal[0], y: P.medal[1] }] || lv.medals || []).find(m => X >= m.x && X < m.x + 4 && Y >= m.y && Y < m.y + 4);
                if (med) { const ma = X - med.x, mb = Y - med.y; smp = (dx, dy) => modPx(crossPc, false, 2 + ma, 2 + mb, dx, dy); }
                else if (lv.rugs && lv.rugs.length) { const XX = X, YY = Y, F = lv.rugF || (lv.rugF = rugField(lv.rugs)); smp = (dx, dy) => rugFieldAt(F, XX, YY, dx, dy) || plainS(dx, dy); }
                else smp = plainS;
                if (lv.theatres && lv.theatres.length) { const XX = X, YY = Y, under0 = smp, th = lv.theatres; smp = (dx, dy) => theatreCarpetAt(th, XX, YY, dx, dy) || under0(dx, dy); }
                if ((lv.smalls && lv.smalls.length) || (lv.arrows && lv.arrows.length)) { const XX = X, YY = Y, under = smp, sm = lv.smalls || [], ars = lv.arrows || []; /* both are the hallway's wood, over a rug too */ smp = (dx, dy) => arrowAt(ars, XX, YY, dx, dy, plainS) || smallAt(sm, XX, YY, dx, dy, plainS) || under(dx, dy); }
                tileDraw(X, Y, smp);
            }
            /* slab edges */
            const pal = ["000000", "af6947", "925030", "925030", "7d4122", "7d4122", "712f16", "000000", "5a1a06", "450e00", "450e00", "000000"].map(hex);
            const yEdge = [], xEdge = [];
            if (!P.notch) for (let X = P.x0; X < P.x1; X++) if (!has.has(X + "," + P.y1) && !holes.has(X + "," + P.y1)) yEdge.push(X);
            if (!P.notch) for (let Y = P.y0; Y < P.y1; Y++) if (!has.has(P.x1 + "," + Y) && !holes.has(P.x1 + "," + Y)) xEdge.push(Y);
            const near = (x, y) => { const q = w.S(x, y); return q[0] > -40 && q[0] < bw + 40 && q[1] > -40 && q[1] < bh + 40; };
            for (const X of yEdge) if (near(X, P.y1) || near(X + 1, P.y1)) for (let u = 0; u <= (has.has((X + 1) + "," + P.y1) ? 15 : 16); u++) pal.forEach((c, d) => { const Q = w.WX(X, P.y1, u, -1 - d); layer.set(Q[0], Q[1], c); });
            for (const Y of xEdge) if (near(P.x1, Y) || near(P.x1, Y + 1)) for (let u = 0; u <= (has.has(P.x1 + "," + (Y - 1)) ? 15 : 16); u++) pal.forEach((c, d) => { const Q = w.WY(P.x1, Y + 1, u, -1 - d); layer.set(Q[0], Q[1], c); });
            if (P.bridge) {
                /* the deep beam and pillars under the bridge */
                for (let u = 0; u <= (P.y1 - P.y0) * 16; u++) for (let d = 13; d < 26; d++) { const Q = w.WY(P.x1, P.y1, u, -d); layer.set(Q[0], Q[1], d === 25 ? C.k : (u >> 1) % 6 === 0 ? C.d1 : C.d2); }
            }
            /* half-level steps */
            for (const st of (P.steps || [])) flightX(w, st[1], st[2], st[3], st[4], st[5], { side: false, band: [1e6, 1e6 + 1] });
            /* the embedded stairs */
            if (P.notch && P.upLv) {
                const zs = w.z; w.z = P.z + Z1;
                for (let X = P.x0; X < P.x1; X++) if (P.upLv.tileSet.has(X + "," + (P.y0 - 1))) for (let u = 0; u <= 16; u++) pal.forEach((c, d) => { const Q = w.WX(X, P.y0, u, -1 - d); layer.set(Q[0], Q[1], c); });
                for (let Y = P.y0; Y < P.y1; Y++) if (P.upLv.tileSet.has((P.x0 - 1) + "," + Y)) for (let u = 0; u <= 16; u++) pal.forEach((c, d) => { const Q = w.WY(P.x0, Y + 1, u, -1 - d); layer.set(Q[0], Q[1], c); });
                w.z = zs;
            }
            for (const f of (P.sf || [])) {
                const was = layer.set, own = Object.prototype.hasOwnProperty.call(layer, "set"), sp = lv.patches.indexOf(P) + 1;
                layer.set = function (x, y, c) { was.call(layer, x, y, c); if (x >= 0 && y >= 0 && x < bw && y < bh) { const p = (y * bw + x) * 4; if (layer.d[p] === c[0] && layer.d[p + 1] === c[1] && layer.d[p + 2] === c[2]) { stairPx[y * bw + x] = 1; stairPatch[y * bw + x] = sp; } } };
                const mine = () => { if (own) layer.set = was; else delete layer.set; };
                if (!f.landing) {
                    flight(w, f);
                    mine();
                    continue;
                }
                const L = f.landing, zs = w.z; w.z = L.z;
                /* the landing's floor is the floor's own wood: the Events Gallery's herringbone where its look is on, not the Hallway's parquet
                   (29 Nov 2026, his pictures: the Basement 2 stair's landing in pale Hallway parquet beside the gallery's dark wood) */
                const inL = (a, b) => a >= L.x0 && a < L.x1 && b >= L.y0 && b < L.y1;
                const landPx = (X, Y, dx, dy) => GHP ? ghStoneAt(X, Y, dx, dy, inL) : (wayOf(cfg.single || lv.way) || {}).planks ? plankAt(X, Y, dx, dy) : modPx(plain, false, 2 + m4(X), 2 + m4(Y), dx, dy);
                for (let Y = L.y0; Y < L.y1; Y++) for (let X = L.x0; X < L.x1; X++) { const XX = X, YY = Y; tileDraw(XX, YY, (dx, dy) => (L.rug && rugFieldAt(L.rug, XX, YY, dx, dy)) || landPx(XX, YY, dx, dy)); }
                /* under its open edge, the wall carries on down to the floor */
                { const H0 = L.z - P.z; if (L.edgeX) { for (let at = L.x0 * 16; at < L.x1 * 16; at++) { const sx = at - L.y1 * 16 + w.ox, base = Math.round((at / 16 + L.y1) * 8) + w.oy - P.z; for (let h = 0; h < H0; h++) { const c = stairWallPx(w, false, L.y1, sx, base - h, h, P.z); if (c) layer.set(sx, base - h, c); } } } else for (let at = L.y0 * 16 + 1; at <= L.y1 * 16; at++) { const sx = L.x1 * 16 - at + w.ox, base = Math.round((L.x1 + at / 16) * 8) + w.oy - P.z; for (let h = 0; h < H0; h++) { const c = stairWallPx(w, true, L.x1, sx, base - h, h, P.z); if (c) layer.set(sx, base - h, c); } } }
                /* its edge, on the side you can see */
                if (L.edgeX) { for (let X = L.x0; X < L.x1; X++) for (let u = 0; u <= 16; u++) pal.forEach((c, d) => { const Q = w.WX(X, L.y1, u, -1 - d); layer.set(Q[0], Q[1], c); }); }
                else for (let Y = L.y0; Y < L.y1; Y++) for (let u = 0; u <= 16; u++) pal.forEach((c, d) => { const Q = w.WY(L.x1, Y + 1, u, -1 - d); layer.set(Q[0], Q[1], c); });
                w.z = zs; mine();
            }
            for (const fl of (P.fl || [])) flightY(w, fl[1], fl[2], fl[3], fl[4], fl[5]);
            if (P.lift !== undefined) lift(w, P.lift, P.y0, { open: cfg.liftOpen });
            for (const lq of (P.liftList || [])) { const zl = P.z, left = typeof lq === "object", lx = left ? lq.x : lq, ly = left ? lq.y : P.y0; (P.raised ? w.sprites : (lv.later = lv.later || [])).push({ depth: lx + ly - .3, tx: lx, ty: ly, draw: () => { const zs = w.z; w.z = zl; lift(w, lx, ly, left ? { open: cfg.liftOpen, left: true } : { open: cfg.liftOpen }); w.z = zs; } }); }
            /* main flights */
            for (const fl of (P.flights || [])) { flightY(w, fl[1], fl[2], fl[3], fl[4], fl[5]); if (fl[6]) signs.push({ s: w.WY(fl[2], fl[3] + 3.5, 0, 22), name: fl[6], alongY: true }); }
            if (P.side) {
                /* a side-on flight along the wall: climbs -x, then a landing into the floor above */
                const s = P.side, xs = s.x + s.w;
                /* the landing on a solid base */
                const zT = Z1;
                const zsave = w.z;
                for (let u = 0; u < s.w * 16; u++) for (let h = 0; h <= zT; h++) { const Q = w.WX(s.x, s.y + s.w, u, h); let c = (u >> 1) % 6 === 0 ? C.d2 : C.d3; if (h === 0 || h >= zT - 12) c = h === zT ? C.k : C.d5; layer.set(Q[0], Q[1], c); }
                w.z = zT;
                for (let Y = s.y; Y < s.y + s.w; Y++) for (let X = s.x; X < s.x + s.w; X++) tileDraw(X, Y, (dx, dy) => modPx(plain, false, 2 + m4(X), 2 + m4(Y), dx, dy));
                w.z = zsave;
                flightX(w, s.y, s.y + s.w, xs, 14, 0);
            }
            const landingQueue = P.queued ? [] : queueScenery(P);
            if (landingQueue.length) { const zs = w.z; landingQueue.sort((a, c) => a.depth - c.depth).forEach(drawSprite); w.z = zs; }
            if (P.tele && !cfg.noTele) teleport(w, "doorD", P.tele[0], P.tele[1], {});
            for (const t of (P.teles || [])) teleport(w, "doorD", t.x, t.y, { flip: !!t.flip });
            if (cfg.avatarS && cfg.avatar && cfg.avatar.lv === lv.id && cfg.avatar.p === lv.patches.indexOf(P)) { const a = cfg.avatar; w.sprites.push({ depth: a.x + a.y + .5, draw: () => { const im = avatarFile("s", a.dir, a.action || "std", a.frame || 0), Q = w.S(a.x, a.y); layer.blit(im, Q[0] - 16, Q[1] + 8 - (im.h - 6)); } }); }
            if (w.recess) { w.sprites.push(...w.recess); w.recess = []; }
            if (P.rails) w.sprites.push(...P.rails);
            w.sprites.sort((a, c) => a.depth - c.depth).forEach(drawSprite);
        };
        /* the top of a handrail coming up the stairs stands above this floor, so it's in this floor's picture */
        for (const q of levels) if (q !== lv) for (const P of q.patches) if (P.notch && P.upLv === lv) for (const f of (P.sf || [])) {
            if (!f.axis || f.tiled) continue; const zUp = P.z + Z1;
            const railRec = railRecOf(f);
            (lv.later = lv.later || []).push({ furni: true, afterFloors: true, depth: f.c0 + f.dTop + 1, tx: f.axis === "y" ? f.c0 : Math.floor(f.dTop), ty: f.axis === "y" ? Math.floor(f.dTop) : f.c0, rect: f.axis === "y" ? { x0: f.c0, x1: f.c1, y0: Math.floor(f.dTop), y1: Math.floor(f.dTop) + 2 } : { x0: Math.floor(f.dTop), x1: Math.floor(f.dTop) + 2, y0: f.c0, y1: f.c1 }, draw: () => flightRails(w, (ro => xmasOn ? ro : { ...ro, garland: false })(railsFor(f, q.patches)), (x, y, col, c, d, z) => { if (z > zUp && seesRail(c, d, z)) { layer.set(x, y, col); noteRail(x, y, railRec, c, d); } }) });      // its garland only at Christmas (10 Nov scan b, renderer 1)
        }
        /* The stair rails go in the one queue before anything is drawn: a stairwell can be drawn from that queue itself, and what's added to it by then is never reached */
        for (const P of drawList) if (P.notch && P.upLv && (!P.raised || raisedLater.includes(P))) {
            const up = P.upLv; if (!up.tileSet) { up.tileSet = new Set(); for (const q of up.patches) if (!q.notch) for (let X = q.x0; X < q.x1; X++) for (let Y = q.y0; Y < q.y1; Y++) up.tileSet.add(X + "," + Y); }
            const landings = (P.sf || []).filter(f => f.landing).map(f => f.landing);
            for (const f of (P.sf || [])) if (!f.landing && f.axis && !f.tiled) (lv.later = lv.later || []).push({ furni: true, afterFloors: !!f.run, depth: (f.axis === "y" ? f.c0 + f.dTop : f.dTop + f.c0) + 40, tx: f.axis === "y" ? f.c0 : Math.floor(f.dTop), ty: f.axis === "y" ? Math.floor(f.dTop) : f.c0, railsOf: P, draw: () => { const zUp = P.z + Z1; flightRails(w, (ro => xmasOn ? ro : { ...ro, garland: false })(railsFor(f, lv.patches)), (x, y, col, c, d, z) => {
                if (z > zUp) return; const t = (zUp - z) / 16; if (P.upLv.tileSet.has(Math.floor(c + t) + "," + Math.floor(d + t))) return; if (!seesRail(c, d, z)) return;
                /* what stands on the landing and nearer than this bit of rail stays in front of it */
                if (x >= 0 && y >= 0 && x < bw && y < bh) { const i = y * bw + x, fx = furniX[i]; if (fx !== NO_FURNI) { const fy = furniY[i]; if (landings.some(L => fx >= L.x0 && fx < L.x1 && fy >= L.y0 && fy < L.y1) && fx + fy + 2 > c + d) return; } }
                if (x >= 0 && y >= 0 && x < bw && y < bh) { const i = y * bw + x; if (!railUnder.has(i) && furniX[i] === NO_FURNI && !stairPx[i]) { const p = i * 4; railUnder.set(i, [layer.d[p], layer.d[p + 1], layer.d[p + 2]]); } }
                layer.set(x, y, col); noteRail(x, y, railRecOf(f), c, d);
            }); } });
        }
        /* a landing's things are drawn with the landing, as part of it, so only the other parts' go in the queue */
        for (const P of raisedLater) { if (P.notch && (P.sf || []).some(f => f.landing)) continue; w.z = P.z; w.sprites = []; queueScenery(P); P.queued = true; }
        for (const P of drawList) if (!P.raised) drawPatch(P);
        delete layer.set;
        const later = lv.later ? lv.later.sort((a, c) => a.depth - c.depth || (a.ty || 0) - (c.ty || 0)) : [];
        w.z = lowest;
        /* The raised parts of the floor and everything standing on the floor, put in one order. A thing goes after the part it stands on and before any part or thing that's nearer;
           where that says nothing, the nearer tile goes last. Things are judged by the ground they cover, with a tile's grace, because the art of a long planter spills over its neighbour's tile. */
        {
            const footOf = q => q.foot || q.rect || (q.tx === undefined ? null : { x0: q.tx, x1: q.tx + 1, y0: q.ty, y1: q.ty + 1 });
            const nodes = [...raisedLater.map(P => ({ P, key: P.x0 + P.y0 - .5, foot: P, wait: 0, then: [], done: false })), ...later.map(q => ({ q, key: q.tx === undefined ? 1e9 : q.depth, foot: footOf(q), wait: 0, then: [], done: false }))];
            const before = (A, B, weak) => { (B.from = B.from || []).push(A); if (weak) (A.weak = A.weak || new Map()).set(B, weak === 2 ? 2 : 1); A.then.push(B); B.wait++; if (A.P && B.q) B.onFloors = (B.onFloors || 0) + 1; };
            /* small steps and short walls belong to the part they stand on: they go down straight after it */
            for (const n of nodes) if (n.q && n.q.withFloor) { const own = tileOf.get(Math.floor(n.q.tx) + "," + Math.floor(n.q.ty)); if (own && own.raised) n.key = own.x0 + own.y0 - .49; else n.q.withFloor = false; }
            const sees = (A, B, G = .99) => (A.x1 <= B.x0 && A.y0 < B.y1 + G && B.y0 < A.y1 + G) || (A.y1 <= B.y0 && A.x0 < B.x1 + G && B.x0 < A.x1 + G);
            const patchBehind = (A, B) => (A.x1 <= B.x0 && A.y0 < B.y1) || (A.y1 <= B.y0 && A.x0 < B.x1);
            /* a railing tile on its line against the ground a thing covers, beside it or touching its ends: 1 the thing is on the near side
               (the railing first), -1 the far side (the thing first), 0 neither wholly */
            const railSide = (e, f) => { const across = e.axis === "y", lo = across ? f.x0 : f.y0, hi = across ? f.x1 : f.y1, a0 = across ? f.y0 : f.x0, a1 = across ? f.y1 : f.x1;
                if (a0 > e.t + 1 || a1 < e.t) return 0; return lo >= e.line && hi > e.line ? 1 : hi <= e.line && lo < e.line ? -1 : 0; };
            for (let i = 0; i < nodes.length; i++) for (let j = 0; j < nodes.length; j++) {
                if (i === j) continue; const A = nodes[i], B = nodes[j];
                /* the parts keep the order already worked out for them; where neither part is behind the other either order would do, so that
                   rule is weak, one cutWeak may drop when it closes a circle (27 Nov 2026) */
                if (A.P && B.P) { if (i < j) before(A, B, !(patchBehind(A.P, B.P) || (A.P.x0 < B.P.x1 && A.P.x1 > B.P.x0 && A.P.y0 < B.P.y1 && A.P.y1 > B.P.y0))); continue; }
                /* a stair's handrail top goes after the floors under it and behind it; after any other floor only as a last resort (weak, tier 2): what
                   stands on that floor in front of the rail goes after the rail, and the floor before what stands on it, a circle (27 Nov 2026) */
                /* a drop's wall goes before a raised part nearer than it, which meets its end at a corner: that part's edge and the wall's top
                   share a pixel or two. Nothing said so: the order fell to which of the two was ready first, which hung on what else the picture
                   took in, so the part's edge painted over the wall's top in the whole picture and not in its squares (28 Nov scan, renderer 3:
                   local F2 22,3) */
                if (A.q && B.P && A.q.runRect && patchBehind(A.q.runRect, B.P) && !A.q.tops.includes(B.P)) { before(A, B); continue; }
                /* a drop's wall goes before what stands in front of it on its low floor, within a few tiles: a thing on the wall's own first row
                   counted as neither behind nor in front of it, so which went first hung on when each was ready, and with the floors above in the
                   picture the wall came after and painted over it (29 Nov 2026, his picture: the bookcase at Ground 122,30 under the pit's wall) */
                /* small steps too: a flight starting at the foot of a drop's wall climbs over it (29 Nov 2026, his picture: Ground 70,48, the wall on x 70 painted over the treads) */
                if (A.q && B.q && A.q.runRect && A.q.dropAxis && !B.q.runRect && B.foot) {
                    const r = A.q.runRect, f = B.foot, ax = A.q.dropAxis === "x";
                    const along = ax ? f.x0 < r.x1 && f.x1 > r.x0 : f.y0 < r.y1 && f.y1 > r.y0, ahead = ax ? f.y0 >= r.y0 && f.y0 < r.y0 + 3 : f.x0 >= r.x0 && f.x0 < r.x0 + 3;
                    if (along && ahead) { before(A, B); continue; }
                }
                if (A.P && B.q) { if (B.q.afterFloors) { const R = B.q.rect || B.foot, P0 = A.P, firm = !R || (R.x0 < P0.x1 && R.x1 > P0.x0 && R.y0 < P0.y1 && R.y1 > P0.y0) || patchBehind(P0, R); before(A, B, firm ? 0 : 2); continue; } const R = B.q.rect || B.foot, O = B.q.over; if ((R && R.x0 < A.P.x1 && R.x1 > A.P.x0 && R.y0 < A.P.y1 && R.y1 > A.P.y0) || (O && O.x0 < A.P.x1 && O.x1 > A.P.x0 && O.y0 < A.P.y1 && O.y1 > A.P.y0)) before(A, B); continue; }
                /* (29 Nov 2026, his: "these small steps on the ground floor don't get drawn behind the piece of floor that the planter is on", Ground
                   68,45) a tile of small steps goes down with the part it stands on, and before a raised part wholly nearer than it, as a drop's wall
                   does. Nothing said so: the steps waited on the things round them and the raised part beside their top end went down first, so the
                   treads painted over its corner and face */
                if (A.q && B.P && A.q.withFloor && !A.q.runRect && A.q.rect && B.P.raised) { const R = A.q.rect; if (!(R.x0 < B.P.x1 && R.x1 > B.P.x0 && R.y0 < B.P.y1 && R.y1 > B.P.y0) && patchBehind(R, B.P)) before(A, B); continue; }
                if (A.q && B.P) { if (A.q.afterFloors) continue; const R = A.q.rect || A.foot; if (R && !(R.x0 < B.P.x1 && R.x1 > B.P.x0 && R.y0 < B.P.y1 && R.y1 > B.P.y0) && patchBehind(R, B.P) && !A.q.withFloor) before(A, B); continue; }
                /* Between a tile of small steps and furniture, each is exactly its tile, with no grace. With it, a tile of steps counted as behind a railing beside the
                   next tile, which goes before the steps' own floor; the circle that made let the steps go down early, under the planters and
                   archways beside them (27 Nov 2026, his: Floor 3 146,-37, a planter covering the top step) */
                const g = A.q && B.q && ((A.q.withFloor && B.q.furni) || (B.q.withFloor && A.q.furni)) ? 0 : .99;      // only against furniture: walls beside the steps keep it
                /* weak (cutWeak may drop it to open a circle): a rule only the grace made, or one between things more than 4 tiles apart, whose
                   pictures can't meet (27 Nov 2026) */
                /* RAILINGS ALONG AN EDGE (29 Nov 2026, his: "these railings clip some of these sofa sprites", the sofa at Floor 1 156,-6 backed onto
                   the stairwell's railing on x 156). A tile of railing stands on its line, so furniture wholly on the near side of that line, beside
                   it or touching its ends, is in front of it. Where the tile's grace can't say (a sofa tile a row behind along the line counted as
                   behind the railing's next tile as much as in front of it), that decides it, so the railing's posts no longer go down after the
                   sofa's back and over it */
                if (A.q && B.q && A.foot && B.foot && (A.q.railEdge || B.q.railEdge) && !(A.q.railEdge && B.q.railEdge) && sees(A.foot, B.foot, g) === sees(B.foot, A.foot, g)) {
                    const E = A.q.railEdge ? A : B, T = E === A ? B : A, o = T.q.furni && !T.q.withFloor && !T.q.railsOf ? railSide(E.q.railEdge, T.foot) : 0;
                    if (o) { if ((o > 0) === (E === A)) before(A, B); continue; }
                }
                if (A.foot && B.foot && sees(A.foot, B.foot, g) && !sees(B.foot, A.foot, g)) before(A, B, !sees(A.foot, B.foot, 0) || Math.max(B.foot.x0 - A.foot.x1, B.foot.y0 - A.foot.y1) > 4);
            }
            /* a sloped drop wall still goes down as early as it may: straight after the last floor it stands over, so the railings and
               furniture beside it stay on top of it as they always were */
            for (const n of nodes) if (n.q && n.q.over) { let k = -Infinity; for (const A of nodes) if (A.P && A.then.includes(n)) k = Math.max(k, A.key); if (k > -Infinity) n.key = Math.min(n.key, k + .02); }
            /* WHEN NOTHING IS FREE, CUT THE CIRCLE WHERE IT IS WEAKEST (27 Nov 2026, his: Floor 3 146,-37 and 154,-37, a planter still covering
               the top step). A circle of rules anywhere left everything after it waiting, and the thing let go was the lowest key of all that
               waited, one nowhere near the circle, its own rules broken for nothing: small steps sort by their floor, so they always won and
               went down before the planters beside them. The circles come from the tile of grace things get (a long planter's art spills over
               its neighbour's tile): a thing a row nearer counted as behind one further along. So the waits are followed back to the circle
               that holds them up, and a rule on it that only the grace made is dropped. Only where there is none is something let go, as before. */
            const cutWeak = from => {
                if (!from) from = nodes.find(n => !n.done && n.wait > 0); if (!from) return false;
                const seen = new Map(), path = []; let cur = from;
                while (cur && !seen.has(cur)) { seen.set(cur, path.length); path.push(cur); cur = (cur.from || []).find(A => !A.done); }
                if (!cur) return false;
                const ring = path.slice(seen.get(cur));
                /* ring[k] waits for ring[k + 1] */
                for (const tier of [1, 2]) for (let k = 0; k < ring.length; k++) {
                    const B = ring[k], A = ring[(k + 1) % ring.length]; if (!A.weak || A.weak.get(B) !== tier) continue;
                    A.weak.delete(B); A.then = A.then.filter(n => n !== B); B.from = B.from.filter(n => n !== A); B.wait--; if (A.P && B.q) B.onFloors--; return true;
                }
                return false;
            };
            for (let left = nodes.length; left > 0; left--) {
                let pick = null, stuck = null;
                for (const n of nodes) { if (n.done) continue; if (n.q && !n.onFloors && (!stuck || n.key < stuck.key)) stuck = n;      /* when things can only be ordered by breaking a rule, break it for a thing whose floor is down, never for the floors themselves */ if (n.wait <= 0 && (!pick || n.key < pick.key)) pick = n; }
                if (!pick && cutWeak(stuck)) { left++; continue; }
                pick = pick || stuck || nodes.find(n => n.P && !n.done) || nodes.find(n => !n.done); pick.done = true; for (const n of pick.then) { n.wait--; if (pick.P && n.q) n.onFloors--; }
                w.z = lowest;
                if (pick.P) { drawPatch(pick.P); delete layer.set; } else drawSprite(pick.q);
            }
            later.length = 0;
        }
        w.z = lowest; later.forEach(drawSprite);
        /* furniture a wall has since been drawn over isn't in front of anything any more: a window (which stops at any furniture) took a rope
           barrier standing behind its wall for one in front, and showed the wallpaper through its glass in the rope's shape (9 Nov scan, content 8) */
        for (let i = 0; i < furniX.length; i++) if (furniX[i] !== NO_FURNI) { const p = i * 4; if (((layer.d[p] << 16) | (layer.d[p + 1] << 8) | layer.d[p + 2]) !== furniC[i]) furniX[i] = NO_FURNI; }
        /* likewise floor a wall has since been drawn over: a floor raised behind a wall (raise the floor only, the Events Gallery's basement)
           still counted as in front of the wall, and cut the lamp, picture and banner hung on it (13 Nov 2026) */
        for (let i = 0; i < mask.length; i++) if (mask[i]) { const p = i * 4; if (((layer.d[p] << 16) | (layer.d[p + 1] << 8) | layer.d[p + 2]) !== fc[i]) mask[i] = 0; }
        /* the plain wallpaper each hung thing covers, so the wall going up under a floor above can still copy it from there (9 Nov scan, renderer 1:
           with garland pixels skipped, it copied from two or three repeats down, where the damask and the stripes' dither don't line up) */
        itemUnder.clear();
        /* a garland hangs over whatever else is on its wall: a window, a poster, a picture (10 Nov 2026, his: "garlands get hidden by windows and
           other wall items"). Each of its tiles goes after the last thing hung on the same wall, still before anything nearer the room */
        /* only things within 6 tiles of it along the wall: everything on the wall made the order depend on what each square happened to reach,
           so neighbouring squares disagreed at a corner (10 Nov scan b, renderer 4) */
        { const onWall = new Map(), along = s => s.axis === "x" || (s.hang && s.hang[0] === "x") ? s.tx : s.ty;
          for (const s of w.afterAll) if (!s.garland && (s.hang || s.axis)) { const k = s.hang || s.axis + s.line; if (!onWall.has(k)) onWall.set(k, []); onWall.get(k).push([along(s), s.depth]); }
          for (const s of w.afterAll) if (s.garland && onWall.has(s.axis + s.line)) { const a = along(s); for (const [b, d] of onWall.get(s.axis + s.line)) if (Math.abs(b - a) <= 6 && d + .001 > s.depth) s.depth = d + .001; } }
        /* the lifts' call plates, over the wall of their own line that was drawn after them; never over furniture or a nearer wall */
        for (let k = 0; k < w.plates.length; k += 4) { const X = w.plates[k], Y = w.plates[k + 1]; if (X < 0 || Y < 0 || X >= bw || Y >= bh) continue; const i = Y * bw + X; if (furniX[i] !== NO_FURNI) continue; const o = wallOwner[i], Q = o && lv.patches[o - 1]; const pl = w.plates[k + 3]; if (Q && (typeof pl === "string" ? Q.x0 !== +pl.slice(1) : Q.y0 !== pl)) continue; const c = w.plates[k + 2], p = i * 4; layer.d[p] = c >> 16; layer.d[p + 1] = (c >> 8) & 255; layer.d[p + 2] = c & 255; }
        const paintedAfter = new Set(); w.afterAll.sort((a, c) => a.depth - c.depth).forEach(s => {
            /* a pixel refused (furniture or a floor in front) keeps its own marks: the pieces' drawing marks w.keep and w.glowing after every set,
               so a sofa in front of a window was left unlit and washed out (14 Nov 2026, his pictures: a window, and the Lost Property sign) */
            const own = Object.prototype.hasOwnProperty.call(layer, "set"), was = layer.set, mine = new Set(), refused = new Map();
            const refuse = i => { if (!refused.has(i)) refused.set(i, [w.keep[i], w.glowing[i]]); };
            layer.set = function (x, y, c) { if (x >= 0 && y >= 0 && x < bw && y < bh) { const i = y * bw + x; /* a garland goes over what else is hung on its own wall (10 Nov 2026, his): those pixels are marked as that wall's, not as furniture in front */
                if (s.garland && itemPx[i] && (s.axis === "y" ? furniX[i] === s.line : furniY[i] === s.line) && !(mask[i] === 1 && zb[i] > s.zHere)) { /* hung on this wall: the garland goes over it */ }
                else if ((furniX[i] !== NO_FURNI && !mine.has(i) && (!s.axis || (s.axis === "y" ? furniX[i] >= s.line + s.out : furniY[i] >= s.line + s.out))) || (mask[i] === 1 && zb[i] > s.zHere)) { refuse(i); return; } if (!itemPx[i] && furniX[i] === NO_FURNI && !stairPx[i] && !lampPx.has(i)) { const p = i * 4; itemUnder.set(i, [layer.d[p], layer.d[p + 1], layer.d[p + 2]]); } mine.add(i); itemPx[i] = 1; paintedAfter.add(i); was.call(layer, x, y, c); furniX[i] = s.tx; furniY[i] = s.ty; furniRun[i] = 0; const p = i * 4; furniC[i] = (layer.d[p] << 16) | (layer.d[p + 1] << 8) | layer.d[p + 2]; } };
            w.z = s.zHere; s.draw();
            for (const [i, [k, g]] of refused) if (!mine.has(i)) { w.keep[i] = k; w.glowing[i] = g; }
            if (own) layer.set = was; else delete layer.set;
        });
        /* a wall light stays in front of a window or poster hung where it is */
        for (const i of paintedAfter) { const c = lampPx.get(i); if (c === undefined) continue; const q = i * 4; layer.d[q] = c >> 16; layer.d[q + 1] = (c >> 8) & 255; layer.d[q + 2] = c & 255; } w.z = lowest;
        /* A wall with a floor above it, whose edge lies right along the wall's top, goes straight up under that floor with no cap of its own, however low its own floor is:
           from the bottom of the upper floor's edge down to where the plain wallpaper starts, the wallpaper's own repeat, taken from further down the same column. */
        /* what has been painted over since is not furniture or a lamp any more, or it would keep old wall from being tidied below */
        for (let i = 0; i < furniX.length; i++) if (furniX[i] !== NO_FURNI) { const p = i * 4; if (((layer.d[p] << 16) | (layer.d[p + 1] << 8) | layer.d[p + 2]) !== furniC[i]) furniX[i] = NO_FURNI; }
        for (const [i, c] of lampPx) { const p = i * 4; if (((layer.d[p] << 16) | (layer.d[p + 1] << 8) | layer.d[p + 2]) !== c) lampPx.delete(i); }
        if (aboveLv && !lv.closed) {
            const upSet = new Set(); for (const q of aboveLv.patches) if (!q.notch) for (let X = q.x0; X < q.x1; X++) for (let Y = q.y0; Y < q.y1; Y++) upSet.add(X + "," + Y);
            const upBase = aboveLv.src.k * Z1, upRise = (X, Y) => (aboveLv.src.rise && aboveLv.src.rise[Math.floor(X / 2) + "," + Math.floor(Y / 2)]) || 0, REPEAT = 18, EDGE_ROWS = 13, CAP_ROWS = 24, WALL_REPEAT = 64, WOOD_ROWS = 46;
            const fill = (sx, y0, y1, yMax, dir, wallAtTile, line, floorZ, edge) => {
                if (sx < 0 || sx >= bw) return;
                /* a hung thing's pixel counts as the wallpaper it covers (itemUnder) */
                const plain = (X, Y) => { const n = Y * bw + X; return !stairPx[n] && !portalPx[n] && (itemPx[n] ? itemUnder.has(n) || railUnder.has(n) : furniX[n] === NO_FURNI || railUnder.has(n)) && !lampPx.has(n); };
                /* a flight whose stairwell lies wholly behind this wall's line is behind the wall, so the wall covers it here: the F2-to-F3 stair's
                   landing and steps showed through as a long streak along the Twister wall (9 Nov scan, content 9) */
                const stairBehind = i => { const Q = stairPatch[i] && lv.patches[stairPatch[i] - 1]; return !!Q && (dir > 0 ? Q.y1 <= line : Q.x1 <= line) && (edge === null || (dir > 0 ? Q.x1 !== edge : Q.y1 !== edge)); };
                /* (edge: this tile's first column, and the tile it starts at: a stairwell that ends right there is beside it, and shares that column, so the stair stays) */
                /* the next repeat down has the same wallpaper, as long as it's still wallpaper and not the wood or the floor below it */
                /* only from the wall that owns most of this column below: where two walls meet at a corner, rows of the other one sat in it and were copied up as a column of little triangles (8 Nov, his, Floor 2 by Kn0ck Kn0ck v0.0) */
                const owners = new Map(); for (let y = Math.max(0, y1 + 1); y <= yMax && y < bh; y++) { const n = y * bw + sx; if (plain(sx, y)) owners.set(wallOwner[n], (owners.get(wallOwner[n]) || 0) + 1); }
                let home = -1, most = 0; for (const [k, v] of owners) if (v > most) { most = v; home = k; }
                /* never an empty pixel: a stairwell's wall is cleared where the floor above stands in front of it, and taking that emptiness left the
                   wall's cap showing at the ends of the Events Gallery's stair opening, tan stubs under the slab's edge (14 Nov scan, renderer 8) */
                const blank = n => layer.d[n * 4] === VOID[0] && layer.d[n * 4 + 1] === VOID[1] && layer.d[n * 4 + 2] === VOID[2];
                const down = (X, Y, last) => { if (X < 0 || X >= bw) return -1; while (Y >= 0 && Y < bh && Y <= last) { if (plain(X, Y) && !blank(Y * bw + X) && (X !== sx || home < 0 || wallOwner[Y * bw + X] === home)) return Y * bw + X; Y += REPEAT; } return -1; };
                for (let y = Math.max(0, y0); y <= y1 && y < bh; y++) {
                    let yy = y; while (yy <= y1) yy += REPEAT;
                    const i = y * bw + sx; if (furniX[i] !== NO_FURNI || lampPx.has(i) || (stairPx[i] && !stairBehind(i)) || itemPx[i]) continue;
                    let j = down(sx, yy, yMax);
                    for (let n = 1; j < 0 && n <= 4; n++) for (const s of [1, -1]) { if (j >= 0 || !wallAtTile(s * n * 4)) continue; const X2 = sx + s * dir * n * WALL_REPEAT; if (X2 < 0 || X2 >= bw) continue; j = down(X2, yy + s * n * WALL_REPEAT / 2, yMax + s * n * WALL_REPEAT / 2); }
                    if (j < 0) { const art = stairWallPx(w, dir < 0, line, sx, y, yMax + WOOD_ROWS - y, floorZ); if (art) { const b2 = i * 4; layer.d[b2] = art[0]; layer.d[b2 + 1] = art[1]; layer.d[b2 + 2] = art[2]; } continue; }
                    const a = j * 4, b2 = i * 4, under = railUnder.get(j) || itemUnder.get(j), from = under || [layer.d[a], layer.d[a + 1], layer.d[a + 2]]; if (from[0] === VOID[0] && from[1] === VOID[1] && from[2] === VOID[2]) continue;
                    layer.d[b2] = from[0]; layer.d[b2 + 1] = from[1]; layer.d[b2 + 2] = from[2];
                    if (wallTag) { wallTag[i] = wallTag[j]; wallC[i] = wallC[j]; }
                }
                /* a full-height dado wall going on up under the floor above (28 Nov 2026): its rail moves up with it, right under that floor's
                   moulding, as it sits under the cap of a wall that stops at its own height. The panelling below was just copied up from its own repeat. */
                if (dadoSet.size) {
                    const at = dir > 0 ? sx - gx + line * 16 : line * 16 + gx - sx, t = dir > 0 ? Math.floor(at / 16) : Math.floor((at - 1) / 16);
                    if (dadoSet.has((dir > 0 ? "x|" : "y|") + line + "|" + t)) {
                        const D = dadoPieces()[dir > 0 ? "seamX" : "seamY"], ci = dir > 0 ? ((at % 128) + 128) % 128 : 138 - (at - Math.floor((at - 1) / 128) * 128);
                        if (D.keep[ci] > 0) dadoRails.push({ sx, y0, y1, yMax, D, ci, skip: i => (stairPx[i] && !stairBehind(i)) || blank(i) });
                    }
                }
            };
            /* Where the floor above changes height along its open edge, its moulding slopes from the higher edge down over the start of the
               lower (the "uneven" wedge, drawn with that floor): under the slope the wall goes on up to the slope's underside, not to the lower
               floor's, or its own cap showed in the gap (14 Nov 2026, his, the Events Gallery). Same sums as wedge(); -Infinity where there's none.
               axis "x": the upper floor's row is `line` (a y), pos runs along x; "y": its column is `line`, pos runs along y. */
            const upZs = new Map(), upTile = (X, Y) => { const k = X + "," + Y; if (!upZs.has(k)) { const T = upSet.has(k) ? aboveLv.patches.find(q => !q.notch && X >= q.x0 && X < q.x1 && Y >= q.y0 && Y < q.y1) : null; upZs.set(k, T ? T.z : null); } return upZs.get(k); };
            const upWedge = (axis, line, pos) => {
                let best = -Infinity; const at = (t, k) => axis === "x" ? upTile(t, k) : upTile(k, t), gone = t => axis === "x" ? !upSet.has(t + "," + (line + 1)) : !upSet.has((line + 1) + "," + t);
                for (let J = Math.floor(pos) - 3; J <= Math.floor(pos) + 4; J++) {
                    const a = at(J - 1, line), b = at(J, line); if (a === null || b === null || a === b || !gone(J - 1) || !gone(J)) continue;
                    if (((aboveLv.src && aboveLv.src.steps) || []).some(st => st.axis === axis && st.b === line + 1 && Math.abs(J - st.line) <= 8)) continue;
                    const lo = Math.min(a, b), drop = Math.abs(a - b), L = Math.min(48, Math.max(24, drop * 3)), n = Math.round(a < b ? (J - pos) * 16 - .5 : (pos - J) * 16 - .5);
                    if (n >= 0 && n < L) best = Math.max(best, lo + Math.round(drop * (1 - (n + .5) / L)));
                }
                /* ...and where small steps run out to that edge, its moulding slopes down the flight like a closed string (the same sums as the floor
                   above draws it with): the wall goes on up under that slope too, or a black gap showed under it with bits of the wall's cap
                   (29 Nov 2026, his pictures: the Events Gallery's edge over the Basement at 54,-13, 54,-23 and 43..45,-4) */
                for (const st of ((aboveLv.src && aboveLv.src.steps) || [])) {
                    if (st.axis !== axis || st.b !== line + 1) continue;
                    const alongY = st.axis === "y", back = alongY ? upTile(st.a, st.line - 1) : upTile(st.line - 1, st.a), nearer = alongY ? upTile(st.a, st.line) : upTile(st.line, st.a), toYou = st.dir === "front";
                    if (back === null || nearer === null) continue;
                    const hi = toYou ? nearer : back, lo = toYou ? back : nearer; if (hi <= lo) continue;
                    const reach = Math.round((hi - lo) / STEP_R) * STEP_D, from = toYou ? st.line - reach : st.line, to = toYou ? st.line : st.line + reach;
                    const t = toYou ? to - pos : pos - from; if (t < -3 / 16 || t > reach + STEP_LIP / (STEP_R / STEP_D)) continue;
                    best = Math.max(best, Math.round(stepEdgeZ(t, hi, lo, reach)));
                }
                return best;
            };
            for (const [key, Q] of tileOf) {
                /* where the wall stands, not the floor: "raise the floor only" lifts the floor and leaves the wall, so measuring from the floor left
                   a strip of the wall's cap under the floor above (14 Nov 2026, his) */
                const [X, Y] = key.split(",").map(Number), f = Q.z - (Q.floorLift || 0);
                /* over an entrance or a tunnel too: its stretch is no ordinary wall, but the wall goes on up above its arch to the floor over it, and left
                   empty there it showed black and the far wall behind (14 Nov 2026, his) */
                if (backWall(X, Y) && (!noneSet.has("x|" + Y + "|" + X) || portalTiles.has("x|" + Y + "|" + X)) && !halfSet.has("x|" + Y + "|" + X) && (upSet.has(X + "," + (Y - 1)) || upSet.has(X + "," + Y))) {
                    const Yu = upSet.has(X + "," + (Y - 1)) ? Y - 1 : Y, zUp = upBase + upRise(X, Yu);
                    /* at an outer corner the corner's own column is the end of this wall and the start of neither, so it went unfilled: a black
                       line down the corner under the floor above, stopping where the wall's own art began (14 Nov scan, renderer 7, F3 by andrejs) */
                    const uEnd = !backWall(X + 1, Y) && sideWall(X + 1, Y - 1) ? 17 : 16;
                    for (let u = 0; u < uEnd; u++) { const sx = (X - Y) * 16 + u + gx, base8 = Math.round((X + u / 16 + Y) * 8) + gy; fill(sx, base8 - Math.max(zUp, upWedge("x", Yu, X + (u + .5) / 16)) + EDGE_ROWS, base8 - (f + Z1) + CAP_ROWS - 1, base8 - f - WOOD_ROWS, 1, n => backWall(X + n, Y), Y, f, u === 0 ? X : null); }
                }
                if (sideWall(X, Y) && (!noneSet.has("y|" + X + "|" + Y) || portalTiles.has("y|" + X + "|" + Y)) && !halfSet.has("y|" + X + "|" + Y) && (upSet.has((X - 1) + "," + Y) || upSet.has(X + "," + Y))) {
                    const Xu = upSet.has((X - 1) + "," + Y) ? X - 1 : X, zUp = upBase + upRise(Xu, Y);
                    for (let u = 0; u < 16; u++) { const sx = (X - Y) * 16 - u + gx, base8 = Math.round((X + Y + u / 16) * 8) + gy; fill(sx, base8 - Math.max(zUp, upWedge("y", Xu, Y + (u + .5) / 16)) + EDGE_ROWS, base8 - (f + Z1) + CAP_ROWS - 1, base8 - f - WOOD_ROWS, -1, n => sideWall(X, Y + n), X, f, u === 0 ? Y : null); }
                }
            }
        }
        for (let i = 0; i < furniX.length; i++) if (furniX[i] !== NO_FURNI) { const p = i * 4; if (((layer.d[p] << 16) | (layer.d[p + 1] << 8) | layer.d[p + 2]) !== furniC[i]) furniX[i] = NO_FURNI; }
        /* Where small steps run out to an open edge of the floor, the moulding slopes down the flight like a staircase's closed string,
           over the steps' ends, and what's under it is left empty so the wall below shows through. All along that edge the wall below
           loses its own cap, so the moulding reads the same from end to end. Done last, or the lower parts' edges paint back over it; railings and furniture stay on top. */
        {
            const voidPx = i => { const p = i * 4; layer.d[p] = VOID[0]; layer.d[p + 1] = VOID[1]; layer.d[p + 2] = VOID[2]; };
            const inB = (x, y) => x >= 0 && y >= 0 && x < bw && y < bh, open = (X, Y) => !has.has(X + "," + Y) && !holes.has(X + "," + Y);
            const capDone = new Set(), base = lv.src ? lv.src.k * Z1 : 0;
            /* follow the line of sight up towards you from a point: higher on it is nearer, so a floor or a wall of this floor met on the way is in front of that point */
            const inFront = (x, y, z) => {
                /* tile by tile along the ray, so it costs next to nothing */
                let t = 0, px = Math.floor(x), py = Math.floor(y); const reachT = (Z1 + 64) / 16;
                while (t < reachT) {
                    const tx = px + 1 - x, ty = py + 1 - y, nt = Math.min(tx, ty) + 1e-6, X = Math.floor(x + nt), Y = Math.floor(y + nt), zz = z + nt * 16, Q = tileAt(X, Y);
                    if (Q && !Q.notch) { if (zz <= Q.z) return true; const tallAt = (axis, line, t2) => { const k = axis + "|" + line + "|" + t2; return noneSet.has(k) ? 0 : halfSet.has(k) ? HALF_WALL : Z1; }; if ((Y > py && backWall(X, Y) && zz <= Q.z + tallAt("x", Y, X)) || (X > px && sideWall(X, Y) && zz <= Q.z + tallAt("y", X, Y))) return true; }
                    t = nt; px = X; py = Y;
                }
                return false;
            };
            for (const st of ((lv.src && lv.src.steps) || [])) {
                const alongY = st.axis === "y", back = alongY ? zAt(st.a, st.line - 1) : zAt(st.line - 1, st.a), nearer = alongY ? zAt(st.a, st.line) : zAt(st.line, st.a), toYou = st.dir === "front";
                if (back === null || nearer === null) continue;
                const hi = toYou ? nearer : back, lo = toYou ? back : nearer;
                if (hi <= lo || (cut !== null && hi > cut)) continue;
                const reach = Math.round((hi - lo) / STEP_R) * STEP_D, from = toYou ? st.line - reach : st.line, to = toYou ? st.line : st.line + reach, C2 = st.b;
                const pt = d => alongY ? [C2, d] : [d, C2], tileBeyond = d => alongY ? [C2, d] : [d, C2], tileOn = d => alongY ? [C2 - 1, d] : [d, C2 - 1];
                let clear = true; for (let d = Math.floor(from); d < Math.ceil(to); d++) { const q = tileBeyond(d); if (!open(q[0], q[1])) clear = false; }
                if (!clear) continue;
                /* height along the edge, distance down the flight from its top */
                const zDown = t => stepEdgeZ(t, hi, lo, reach);
                const t1 = reach + STEP_LIP / (STEP_R / STEP_D);
                for (let k = -3; k <= Math.ceil(t1 * 16); k++) {
                    const t = k / 16, d = toYou ? to - t : from + t, [X, Y] = pt(d), sx = Math.round((X - Y) * 16) + gx, rowAt = z => Math.round((X + Y) * 8) + gy - z;
                    const top = rowAt(Math.round(zDown(t))) + 1, bottom = rowAt(lo) + FLOOR_EDGE.length;
                    if (lv.below) { const y0 = rowAt(base) + 13; (lv.below.noCap = lv.below.noCap || []).push([sx, y0, y0 + WALL_CAP - 3]); }
                    for (let y = top; y <= bottom; y++) {
                        if (!inB(sx, y)) continue; const i = y * bw + sx; if (furniX[i] !== NO_FURNI || inFront(X, Y, rowAt(0) - y) || (alongY ? inFront(X, Y + .06, rowAt(0) - y) || inFront(X, Y - .06, rowAt(0) - y) : inFront(X + .06, Y, rowAt(0) - y) || inFront(X - .06, Y, rowAt(0) - y))) continue;
                        if (y - top < FLOOR_EDGE.length) { const c = FLOOR_EDGE[y - top], p = i * 4; layer.d[p] = c[0]; layer.d[p + 1] = c[1]; layer.d[p + 2] = c[2]; } else voidPx(i);
                    }
                }
                /* the wall below loses its cap along this whole edge */
                if (!lv.below) continue;
                const edgeTile = t => { const a = tileOn(t), b = tileBeyond(t); return has.has(a[0] + "," + a[1]) && open(b[0], b[1]); };
                const list = (lv.below.noCap = lv.below.noCap || []);
                const walk = (t0, dir) => { for (let t = t0; edgeTile(t); t += dir) {
                    const key = (alongY ? "y" : "x") + C2 + "|" + t; if (capDone.has(key)) continue; capDone.add(key);
                    const a = tileOn(t); if (zAt(a[0], a[1]) !== base) continue;
                    for (let u = 0; u < 16; u++) { const [X, Y] = pt(t + u / 16), sx = Math.round((X - Y) * 16) + gx, y0 = Math.round((X + Y) * 8) + gy - base + 13; list.push([sx, y0, y0 + WALL_CAP - 3]); }
                } };
                walk(Math.floor(from), -1); walk(Math.floor(from) + 1, 1);
            }
        }
        /* Along the open edge of a floor, where the floor changes height the moulding doesn't stop dead: from the higher floor's edge it slopes down over the start of the lower one and runs into its edge, as it does beside small steps. */
        if (uneven) {
            const inB = (x, y) => x >= 0 && y >= 0 && x < bw && y < bh, gone = (X, Y) => !has.has(X + "," + Y) && !holes.has(X + "," + Y);
            const stepsThere = (axis, line, at) => ((lv.src && lv.src.steps) || []).some(st => st.axis === axis && st.b === line && Math.abs(at - st.line) <= 8);
            const inSight = (x, y, z) => { let t = 0, px = Math.floor(x), py = Math.floor(y); while (t < 8) { const tx = px + 1 - x, ty = py + 1 - y, nt = Math.min(tx, ty) + 1e-6, X = Math.floor(x + nt), Y = Math.floor(y + nt), Q = tileAt(X, Y); if (Q && !Q.notch && z + nt * 16 < Q.z) return false; t = nt; px = X; py = Y; } return true; };
            /* one edge, one junction: along +1 on screen from the junction into the lower floor, or -1 */
            const wedge = (axis, line, at, dir, lo, hi) => {
                const drop = hi - lo, L = Math.min(48, Math.max(24, drop * 3));      // a big drop is steep, or the slope hides tiles you can walk on
                /* the higher floor's first column shares its pixels with the lower tile, whose moulding hung on there below the higher one's: cleared to the same depth as the higher floor's */
                { const u = dir > 0 ? -1 : 0, sx = (axis === "x" ? (at - line) : (line - at)) * 16 + u + gx, base = ((axis === "x" ? at + line : line + at) * 8) + gy - lo + (axis === "x" ? Math.floor(u / 2) : -Math.ceil(u / 2));
                  const edgeC = new Set(FLOOR_EDGE.map(c => (c[0] << 16) | (c[1] << 8) | c[2]));
                  /* ...and the lower tile's own corner, its last two pixels of floor on that column: left there, they floated in the void under the
                     edge as a 2px tan dot (29 Nov 2026 scan: Hallway G 165,23 and F1 107,-2) */
                  for (let y = base + 1 - drop + FLOOR_EDGE.length; y <= base + FLOOR_EDGE.length; y++) { if (!inB(sx, y)) continue; const i = y * bw + sx, q = i * 4, v = (layer.d[q] << 16) | (layer.d[q + 1] << 8) | layer.d[q + 2]; if (furniX[i] !== NO_FURNI || !(edgeC.has(v) || (mask[i] && zb[i] === lo && fc[i] === v))) continue; layer.d[q] = VOID[0]; layer.d[q + 1] = VOID[1]; layer.d[q + 2] = VOID[2]; } }
                for (let n = 0; n < L; n++) {
                    /* n pixels along from the junction: u is the screen column from the point (at, line) */
                    const u = dir > 0 ? n : -1 - n, along = axis === "x" ? (u + .5) / 16 : -(u + .5) / 16;
                    const X = axis === "x" ? at + along : line, Y = axis === "x" ? line : at + along;
                    const tileX = axis === "x" ? Math.floor(X) : line - 1, tileY = axis === "x" ? line - 1 : Math.floor(Y), Q = tileOf.get(tileX + "," + tileY);
                    if (!Q || Q.notch || Q.z !== lo || !gone(axis === "x" ? tileX : line, axis === "x" ? line : tileY)) break;
                    const sx = (axis === "x" ? (at - line) : (line - at)) * 16 + u + gx, base = ((axis === "x" ? at + line : line + at) * 8) + gy - lo + (axis === "x" ? Math.floor(u / 2) : -Math.ceil(u / 2));
                    const top = base + 1 - Math.round(drop * (1 - (n + .5) / L));
                    for (let d = 0, y = top; y <= base + FLOOR_EDGE.length; d++, y++) {
                        if (!inB(sx, y)) continue; const i = y * bw + sx; if (furniX[i] !== NO_FURNI || !inSight(X, Y, (X + Y) * 8 + gy - y)) continue;
                        /* the whole moulding, as deep as on either floor, then nothing down to the lower floor's own edge, so what's below shows,
                           as beside small steps. Its old plain dark underside hung below the higher floor's moulding at the junction, a notch
                           under the edge (14 Nov 2026, his, the Events Gallery) */
                        const q = i * 4; if (d < FLOOR_EDGE.length) { const c = FLOOR_EDGE[d]; layer.d[q] = c[0]; layer.d[q + 1] = c[1]; layer.d[q + 2] = c[2]; } else { layer.d[q] = VOID[0]; layer.d[q + 1] = VOID[1]; layer.d[q + 2] = VOID[2]; }
                    }
                }
            };
            for (const [key, Q] of tileOf) {
                if (Q.notch) continue;
                const [X, Y] = key.split(",").map(Number);
                if (gone(X, Y + 1)) { const N = tileOf.get((X + 1) + "," + Y); if (N && !N.notch && N.z !== Q.z && gone(X + 1, Y + 1) && !stepsThere("x", Y + 1, X + 1)) { if (cut === null || Math.max(N.z, Q.z) <= cut) { if (N.z < Q.z) wedge("x", Y + 1, X + 1, 1, N.z, Q.z); else wedge("x", Y + 1, X + 1, -1, Q.z, N.z); } } }
                if (gone(X + 1, Y)) { const N = tileOf.get(X + "," + (Y + 1)); if (N && !N.notch && N.z !== Q.z && gone(X + 1, Y + 1) && !stepsThere("y", X + 1, Y + 1)) { if (cut === null || Math.max(N.z, Q.z) <= cut) { if (N.z < Q.z) wedge("y", X + 1, Y + 1, -1, N.z, Q.z); else wedge("y", X + 1, Y + 1, 1, Q.z, N.z); } } }
            }
        }
        /* anything painted over a floor pixel since is not floor any more */
        for (let i = 0; i < mask.length; i++) if (mask[i]) { const p = i * 4; if (((layer.d[p] << 16) | (layer.d[p + 1] << 8) | layer.d[p + 2]) !== fc[i]) mask[i] = 0; }
        const stairPlaques = [];
        for (const ss of (lv.stairSigns || [])) { const zs = w.z; w.z = ss.z; const q = w.WX(ss.x, ss.y, 0, 0); stairPlaques.push({ s: q, z: ss.z, line: ss.y, name: ss.name, sign: ss.sign || {} }); w.z = zs; }
        if (wallTag) for (let i = 0; i < wallTag.length; i++) if (wallTag[i]) { const p = i * 4; if (((layer.d[p] << 16) | (layer.d[p + 1] << 8) | layer.d[p + 2]) !== wallC[i]) wallTag[i] = 0; }
        /* the giant tree's lowest boughs hang out over the floor round it; a plain floor drawn after them can't be in front of them, so they go back on top */
        for (let k = 0; k < w.treeAll.length; k += 3) { const i = w.treeAll[k], v = w.treeAll[k + 1], p = i * 4; if (furniX[i] !== NO_FURNI || !mask[i] || ((layer.d[p] << 16) | (layer.d[p + 1] << 8) | layer.d[p + 2]) === v) continue; layer.d[p] = v >> 16; layer.d[p + 1] = (v >> 8) & 255; layer.d[p + 2] = v & 255; const t = w.bigTrees[0]; if (t) { furniX[i] = t.fx; furniY[i] = t.fy; furniC[i] = v; } if (w.treeAll[k + 2]) { w.keep[i] = v + 1; w.glowing[i] = v + 1; } }
        /* A full-height dado wall going on up under the floor above (28 Nov 2026): its rail moves up with it, right under that floor as you see it,
           as it sits under the cap of a wall that stops at its own height. The panelling up there is its own repeat, copied up by the fill above.
           Where the floor above is in front (done: drawn by a floor above, as its moulding sloping down beside its small steps) the wall starts
           lower, and the rail goes under that. Done before the colour and the light,
           so the rail takes them as the rest of the wall does; the cap tidy under such a slope (lv.noCap, after the light) leaves it alone. */
        /* A drop's wall beside small steps on its own floor (noted as drawn, dropSkirts): the steps went down after it over its foot. Its skirting, its own
           bottom rows, goes back on at the lowest row still showing in each column, so it steps up with the treads (29 Nov 2026, his pictures: the
           Events Gallery's panelled walls beside the Basement's flights). Before the colour and the light, like the rest of the wall. */
        { const found = dropSkirts.map(({ sx, fy, top, snap }) => { const at = y => { const p = (y * bw + sx) * 4; return (layer.d[p] << 16) | (layer.d[p + 1] << 8) | layer.d[p + 2]; }; let y = fy; while (y >= top && !(y < bh && at(y) === snap[y - top])) y--; return fy - y; });
        /* a column whose tread height jumps more than a step away from a neighbour's is something else over the wall's foot there (a post, a corner), not a tread: left alone */
        const odd = k => { const h = found[k], n = [k - 1, k + 1].filter(j => j >= 0 && j < found.length && Math.abs(dropSkirts[j].sx - dropSkirts[k].sx) === 1); return n.some(j => Math.abs(found[j] - h) > 4); };
        const outlined = rec => { let n = 0; for (let j = 1; j <= 9; j++) if (rec.fy - j >= rec.top && rec.snap[rec.fy - j - rec.top] === 0) n++; return n > 1; }, corners = dropSkirts.filter(outlined).map(r => r.sx);
        dropSkirts.forEach((rec, k) => { if (odd(k) || corners.some(c => Math.abs(c - rec.sx) <= 3)) return; const { sx, fy, top, snap, stepRise } = rec;
            const at = y => { const p = (y * bw + sx) * 4; return (layer.d[p] << 16) | (layer.d[p + 1] << 8) | layer.d[p + 2]; }, mine = y => y >= top && y <= fy && y < bh && at(y) === snap[y - top];
            let yT = fy; while (yT >= top && !mine(yT)) yT--;
            if (yT >= fy - 1 || yT < top || fy - 9 < top + FLOOR_EDGE.length + 2 || fy - yT > stepRise + 8) return;      // its foot shows, nothing of it does, or it's too short to have a skirting of its own
            let blacks = 0; for (let j = 1; j <= 9; j++) if (fy - j >= top && snap[fy - j - top] === 0) blacks++; if (blacks > 1) return;      // a corner's or an end's outline, not a skirting
            let room = 0; while (room < 9 && yT - room >= top + FLOOR_EDGE.length + 2 && mine(yT - room)) room++; if (room < 9) return;      // the whole skirting fits, or none of it goes on
            for (let j = 0; j < 9; j++) { const y = yT - j, src = fy - 1 - j; /* never over the moulding along its top */ if (y < top + FLOOR_EDGE.length + 2 || src < top || !mine(y)) continue; const v = snap[src - top], p = (y * bw + sx) * 4; layer.d[p] = v >> 16; layer.d[p + 1] = (v >> 8) & 255; layer.d[p + 2] = v & 255; }
        }); }
        if (dadoRails.length) {
            const isVoid = i => { const p = i * 4; return layer.d[p] === VOID[0] && layer.d[p + 1] === VOID[1] && layer.d[p + 2] === VOID[2]; };
            const slopeCols = new Set((lv.noCap || []).map(q => q[0]));
            /* a floor's edge moulding drawn right over the wall's top (its last rows, from the bottom up): that's the top, not more wall */
            const edgeAbove = (sx, y) => { for (let k = 1; k <= 4; k++) { const yy = y - k; if (yy < 0) return false; const p = (yy * bw + sx) * 4, c = FLOOR_EDGE[FLOOR_EDGE.length - k]; if (layer.d[p] !== c[0] || layer.d[p + 1] !== c[1] || layer.d[p + 2] !== c[2]) return false; } return true; };
            for (const { sx, y0, y1, yMax, D, ci, skip } of dadoRails) {
                let top = Math.max(0, y0);
                if (top < bh && done[top * bw + sx]) { while (top <= y1 && top < bh && done[top * bw + sx]) top++; }
                /* under the floor above's moulding where it slopes down beside its small steps (the columns it asked to lose their cap, lv.noCap),
                   that floor leaves the space under its moulding empty, so the wall shows higher up: up to the moulding */
                else if (slopeCols.has(sx) && !edgeAbove(sx, top)) while (top - 1 >= 0 && top - 1 > y0 - Z1 && !done[(top - 1) * bw + sx] && !isVoid((top - 1) * bw + sx)) top--;
                const free = i => !(furniX[i] !== NO_FURNI || lampPx.has(i) || itemPx[i] || portalPx[i] || skip(i));
                /* the wall's own rail and its shadow can stand a few rows lower than the fill's reach (y1 is the ordinary wall's cap and the top of
                   its paper): under the new rail, down to where they could be, the panelling again, from its own repeat further down */
                const keep = D.keep[ci], P = Math.max(1, D.per[ci]), yEnd = y1 + D.cap[ci] + keep;
                let tag = 0;
                for (let y = Math.max(0, top + keep); y <= yEnd && y < bh && y <= yMax; y++) {
                    const i = y * bw + sx; if (done[i] || !free(i) || isVoid(i)) continue;
                    let src = y; while (src <= yEnd) src += P; if (src >= bh) continue;
                    const j = src * bw + sx; if (!free(j) || isVoid(j)) continue;
                    layer.d[i * 4] = layer.d[j * 4]; layer.d[i * 4 + 1] = layer.d[j * 4 + 1]; layer.d[i * 4 + 2] = layer.d[j * 4 + 2];
                    if (wallTag) { wallTag[i] = wallTag[j]; wallC[i] = wallC[j]; tag = wallTag[j]; }
                }
                for (let k = 0; k < keep; k++) {
                    const y = top + k; if (y < 0 || y >= bh || y > yMax) continue;
                    const i = y * bw + sx; if (!free(i)) continue;
                    const r = D.r0[ci] + D.cap[ci] + k; if (r < 0 || r >= D.h) continue; const q = (r * D.w + ci) * 4; if (D.rgba[q + 3] < 128) continue;
                    layer.d[i * 4] = D.rgba[q]; layer.d[i * 4 + 1] = D.rgba[q + 1]; layer.d[i * 4 + 2] = D.rgba[q + 2]; dadoRailPx.add(i);
                    if (wallTag) { wallTag[i] = tag; wallC[i] = (D.rgba[q] << 16) | (D.rgba[q + 1] << 8) | D.rgba[q + 2]; }
                }
            }
        }
        /* colour, then light from each lamp, then the signs */
        const colour = cfg.single || lv.way;
        /* only what's still showing: furniture or a nearer wall may have gone over it since */
        for (const [i, c] of lampPx) { const p = i * 4; if (((layer.d[p] << 16) | (layer.d[p + 1] << 8) | layer.d[p + 2]) !== c) lampPx.delete(i); }
        /* ...nor a wall: the rare-item case's glass stayed on the wall drawn in front of it (29 Nov 2026 scan, Hallway F3 154,-50) */
        const tintsLeft = w.tints.filter(t => { const p = (t[1] * bw + t[0]) * 4; return wallPaint[t[1] * bw + t[0]] === t[5] && (((layer.d[p] << 16) | (layer.d[p + 1] << 8) | layer.d[p + 2]) === t[4] || furniX[t[1] * bw + t[0]] === NO_FURNI); });
        recolour(layer, colour, [0, 0, bw, bh], w.keep, wallTag ? { tag: wallTag, ways: wallWays } : null);
        for (const [X, Y, c, A] of tintsLeft) { const p = (Y * bw + X) * 4; if (A === 200) { for (let k = 0; k < 3; k++) layer.d[p + k] = Math.min(255, layer.d[p + k] * c[k] / 128); } else { const m = (A - 1) / 100; for (let k = 0; k < 3; k++) layer.d[p + k] = layer.d[p + k] * (1 - m) + c[k] * m; } }
        /* a lamp's foot shadow, on the floor only: after the colouring, since a darkened pixel isn't one of the floor's colours any more */
        for (const [sx, sy, sz] of w.footShadows) for (let j = -5; j <= 6; j++) for (let i = -11; i <= 11; i++) {
            const e = (i * i) / 110 + ((j - 1) * (j - 1)) / 27; if (e > 1) continue;
            const X = sx + i + 1, Y = sy + j; if (X < 0 || Y < 0 || X >= bw || Y >= bh || !mask[Y * bw + X] || (sz !== undefined && zb[Y * bw + X] !== sz)) continue;
            const k = e < .45 ? .62 : e < .75 ? .74 : .86, q = (Y * bw + X) * 4; layer.d[q] *= k; layer.d[q + 1] *= k; layer.d[q + 2] *= k;
        }
        const dim = lv.closed ? (lv.dim || .5) : 1;
        const lamps = w.lamps.filter(l => !l.tele).map(l => { const key = lampKey(l.tx, l.ty); let c = (lv.closed && key % 3) ? null : M.lamp(l.free || l.colour || Mname !== "failing" ? 0 : key);
            /* a light with its own colour: as strong as the mood's lights, in that colour */
            if (c && l.colour) { const q = hex(l.colour.replace(/^#/, "")), top = Math.max(q[0], q[1], q[2], 1), power = Math.max(...c); c = q.map(v => v / top * power * (l.sign ? .42 : 1)); }
            return c && !l.dead ? { ...l, c } : null; }).filter(Boolean);
        /* the lamps that can reach each 16px column, in their own order, so every pixel isn't checked against every lamp on the floor (10 Nov
           2026, editor speed): the same lamps in the same order as before, so the light comes out identical */
        const LB = 16, lampCols = new Map(), nearLamps = x => { const b = Math.floor(x / LB); let s = lampCols.get(b); if (!s) { const a = b * LB; s = lamps.filter(l => l.x - a <= 340 + LB && a - l.x <= 340); lampCols.set(b, s); } return s; };
        const lightAt = (x, y, isFloor, zv) => {
            const L = [M.amb[0], M.amb[1], M.amb[2]], top = [0, 0, 0], rest = [0, 0, 0];
            for (const l of nearLamps(x)) {
                const dxs = x - l.x; if (dxs > 340 || dxs < -340) continue;
                let d;
                if (isFloor) {
                    const rx = x - gx, ry = y - gy + zv, fx = (rx + 2 * ry) / 32, fy = (2 * ry - rx) / 32;
                    const lfx = l.free ? l.tx : l.axisY ? l.tx + 1.6 : l.tx, lfy = l.free ? l.ty : l.axisY ? l.ty : (l.ty + 1.6);
                    d = Math.sqrt((fx - lfx) * (fx - lfx) + (fy - lfy) * (fy - lfy)) / M.tiles;
                    const dz = Math.abs(zv - (l.lz === undefined ? zv : l.lz)); if (dz) d = Math.hypot(d, dz / 16 / M.tiles);
                } else {
                    const dh = y - l.y - dxs / 2 * (l.axisY ? -1 : l.free ? 0 : 1);
                    d = Math.sqrt(dxs * dxs + dh * dh * 1.2) / M.px;
                }
                if (d < 1) { const f = (1 - d) * (1 - d) * M.p; for (let k = 0; k < 3; k++) { const v = f * l.c[k]; if (v > top[k]) { rest[k] += top[k]; top[k] = v; } else rest[k] += v; } }
            }
            for (let k = 0; k < 3; k++) L[k] += top[k] + rest[k] * .28;
            return L;
        };
        const furniLight = new Map();
        for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
            const p = (y * bw + x) * 4;
            if (layer.d[p] === VOID[0] && layer.d[p + 1] === VOID[1] && layer.d[p + 2] === VOID[2]) continue;
            if (w.glowing[y * bw + x] && w.glowing[y * bw + x] === ((layer.d[p] << 16) | (layer.d[p + 1] << 8) | layer.d[p + 2]) + 1) continue;   // a lit shade makes its own light
            /* The light itself is smooth. It used to be cut into 7 steps and dithered with a 4x4 pattern, which covered dark rooms in tiny diamonds.
               Furniture takes the light of the floor it stands on, so it isn't dark on a bright floor. */
            const i0 = y * bw + x, f = mask[i0] === 1;
            let L;
            if (furniX[i0] !== NO_FURNI) {
                /* Each column of a piece takes the light of the ground under it: along the middle of the run for a long piece, so the light passes smoothly from one end to the other, and through the middle of its tile for a single one */
                const fx0 = furniX[i0], fy0 = furniY[i0], run = furniRun[i0], kt = fx0 + "," + fy0 + "," + run + "," + x; L = furniLight.get(kt);
                if (!L) { const zt0 = zAt(fx0, fy0), zt = zt0 === null ? lowest : zt0, D = (x - gx) / 16, sum = run === 1 ? D + 2 * fy0 + 1 : run === 2 ? 2 * fx0 + 1 - D : fx0 + fy0 + 1; L = lightAt(x, sum * 8 + gy - zt, true, zt); furniLight.set(kt, L); }
            }
            else L = lightAt(x, y, f, zb[i0]);
            const k0 = L[0] * dim, k1 = L[1] * dim, k2 = L[2] * dim;
            /* lit past full: the colour scaled down whole and eased towards white, as an overexposed light does, rather than each channel cut off
               at 255 on its own, which left a pillar by a lamp flat neon orange with its grain gone (10 Nov scan, renderer 7). Furniture only: the
               floors and walls keep the golden lamplight he knows */
            let r0 = layer.d[p] * k0, g0 = layer.d[p + 1] * k1, b0 = layer.d[p + 2] * k2; const top = Math.max(r0, g0, b0);
            if (top > 255 && furniX[i0] !== NO_FURNI && Math.max(k0, k1, k2) > 1.35) { const sc = 255 / top, wh = Math.min(.5, (top - 255) / top * .6); r0 = r0 * sc * (1 - wh) + 255 * wh; g0 = g0 * sc * (1 - wh) + 255 * wh; b0 = b0 * sc * (1 - wh) + 255 * wh; }
            layer.d[p] = Math.min(255, r0); layer.d[p + 1] = Math.min(255, g0); layer.d[p + 2] = Math.min(255, b0);
        }
        /* The Christmas trees' glow (10 Nov 2026, his: "I'm seeing no glow ... the glow must give users that nostalgic cosy christmas feeling"):
           the giant tree and our own firs, in every light, strongest in the dark. Four parts:
           - a warm pool of light on the floor and walls round it, as a room lit by a tree is;
           - light from inside the tree: its needles warmer and brighter towards the trunk, as if the strands behind shine through;
           - a soft halo round every bulb in the bulb's own colour, so the lights bloom rather than sit as dots;
           - the star: a warm round glow and four faint rays.
           Bulbs and star stay as drawn (w.glowing keeps them out of the night's dimming). The page adds a slow twinkle on top (live-trees.js). */
        { const dark = Math.max(0, Math.min(1, 1 - (M.amb[0] + M.amb[1] + M.amb[2]) / 3));
          /* above: the giant tree rises through the floor above, whose back wall is drawn over this floor there, so its star and top bulbs light that wall too (kept in w.glowAbove for the floors' compositing) */
          let above = -1; w.glowAbove = w.glowAbove || new Map();
          /* never into empty space: lit, it stopped counting as empty and hid a lower floor showing through (10 Nov scan, renderer 2) */
          const empty = i => layer.d[i] === VOID[0] && layer.d[i + 1] === VOID[1] && layer.d[i + 2] === VOID[2];
          const add = (x, y, c, a) => { if (x < 0 || y < 0 || x >= bw || y >= bh || a <= 0) return; const n = y * bw + x, i = n * 4; if (empty(i)) return; layer.d[i] = Math.min(255, layer.d[i] + c[0] * a); layer.d[i + 1] = Math.min(255, layer.d[i + 1] + c[1] * a); layer.d[i + 2] = Math.min(255, layer.d[i + 2] + c[2] * a); if (y < above) { const g = w.glowAbove.get(n) || [0, 0, 0]; g[0] += c[0] * a; g[1] += c[1] * a; g[2] += c[2] * a; w.glowAbove.set(n, g); } };
          /* warm light added the way a lamp adds it: more on what is already light, and easing off towards white rather than clipping to flat orange (the pillars by the tree went neon) */
          const lightUp = (x, y, a) => { if (x < 0 || y < 0 || x >= bw || y >= bh || a <= 0) return; const i = (y * bw + x) * 4; if (empty(i)) return; const up = (v, m, k) => v + (255 - v) * Math.min(1, (v * m + k) * a / 255); layer.d[i] = up(layer.d[i], 1.25, 70); layer.d[i + 1] = up(layer.d[i + 1], .95, 42); layer.d[i + 2] = up(layer.d[i + 2], .45, 14); };
          for (const t of w.bigTrees) {
              const fp = t.fp, big = t.big, li = t.li, cx = t.X0 + fp.ox, cy = t.Y0 + fp.oy; above = big ? cy - 120 : -1; const mine = (X, Y) => X >= 0 && Y >= 0 && X < bw && Y < bh && furniX[Y * bw + X] === t.fx && furniY[Y * bw + X] === t.fy;
              /* the pool: an ellipse on the floor round its foot, as wide as the tree's lights reach; on the tree itself only a touch, so its own lights still read */
              const RX = big ? 320 : Math.max(70, fp.w * 1.7), RY = RX / 2, pool = (big ? .16 : .12) + (big ? .74 : .5) * dark;
              for (let y = Math.floor(-RY * 1.45); y < RY; y++) for (let x = -RX; x < RX; x++) { const d = Math.hypot(x / RX, (y - RY * .06) / RY); if (d < 1) { const X = cx + x, Y = cy + y; lightUp(X, Y, pool * (mine(X, Y) ? .3 : 1) * Math.pow(1 - d, 1.3)); } }
              /* from inside: each needle pixel warmed by how near the trunk it is across that row, and more in its lower, fuller part */
              const inner = .07 + .2 * dark, hw = fp.w / 2;
              for (let j = 0; j < fp.h; j++) for (let i = 0; i < fp.w; i++) { const X = t.X0 + i, Y = t.Y0 + j; if (!mine(X, Y)) continue; const p = (Y * bw + X); if (w.glowing[p]) continue; const across = 1 - Math.min(1, Math.abs(i - fp.ox) / hw), down = Math.min(1, j / fp.h + .15); lightUp(X, Y, inner * across * across * down); }
              /* a halo round every bulb */
              const R = big ? 4.6 : 3.6, halo = .16 + .42 * dark;
              /* only for a bulb that can be seen: one hidden by a pillar or a nearer tree put a ring of glow on top of it (10 Nov scan, renderer 1) */
              for (const b of fp.bulbs || []) { const bx = t.X0 + b[0], by = t.Y0 + b[1], c = [b[2], b[3], b[4]]; if (!mine(bx, by) || !w.glowing[by * bw + bx]) continue; for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) { const d = Math.hypot(dx, dy); if (d <= .5 || d >= R) continue; const X = bx + dx, Y = by + dy; if (X < 0 || Y < 0 || X >= bw || Y >= bh || w.glowing[Y * bw + X]) continue; add(X, Y, c, halo * Math.pow(1 - d / R, 2)); } }
              /* the star: the middle of the lit pixels at the top of the lights picture (its gold, not the bulbs below it) */
              let sx = cx, sy = t.Y0 + 4; { let n = 0, X = 0, Y = 0; for (let j = 0; j < Math.min(li.h, big ? 34 : 18); j++) for (let i = 0; i < li.w; i++) { const q = (j * li.w + i) * 4; if (!li.rgba[q + 3] || li.rgba[q] + li.rgba[q + 1] < 400 || li.rgba[q + 2] > li.rgba[q + 1]) continue; n++; X += i; Y += j; } if (n) { sx = t.X0 + Math.round(X / n); sy = t.Y0 + Math.round(Y / n); } }
              const SR = big ? 48 : 18, star = .3 + .6 * dark, gold = [255, 226, 150];
              if (!mine(sx, sy)) continue;            // the star hidden by something in front: no glow on that
              for (let y = -SR; y <= SR; y++) for (let x = -SR; x <= SR; x++) { const d = Math.hypot(x, y); if (d < SR && d > .5) add(sx + x, sy + y, gold, star * Math.pow(1 - d / SR, 1.9)); }
              const RL = big ? 44 : 18; for (let k = 2; k < RL; k++) { const a = (.1 + .22 * dark) * Math.pow(1 - k / RL, 1.6); add(sx + k, sy, gold, a); add(sx - k, sy, gold, a); add(sx, sy + k, gold, a * .8); add(sx, sy - k, gold, a); }
          } }
        /* the tree's always lit, and lights the room round it */
        for (const g of w.treeGlows) { const X0 = Math.round(g[0]), Y0 = Math.round(g[1]) - 6, gl = (cx, cy, R, sy, a) => { for (let y = Math.max(0, Math.floor(cy - R * sy)); y < Math.min(bh, cy + R * sy); y++) for (let x = Math.max(0, Math.floor(cx - R)); x < Math.min(bw, cx + R); x++) { const d = Math.hypot(x - cx, (y - cy) / sy) / R; if (d >= 1) continue; const i = (y * bw + x) * 4, k = a * (1 - d); if (layer.d[i] === 7 && layer.d[i + 1] === 6 && layer.d[i + 2] === 10) continue; layer.d[i] = Math.min(255, layer.d[i] + 255 * k); layer.d[i + 1] = Math.min(255, layer.d[i + 1] + 190 * k); layer.d[i + 2] = Math.min(255, layer.d[i + 2] + 96 * k); } }; gl(X0, Y0, 60, .55, .3); gl(X0, Y0 - 34, 48, 1, .16); }
        if (w.sunWins.length) { const HT = { sofa: 14, chair: 14, table: 14, smtable: 14, ero: 20, ero_stone: 20, ero_walnut: 20, ero_evergreen: 20, ero_flower: 20, cabinet: 40, shelf: 40, plant: 26, statue: 60, fountain: 20, rarecase: 40, water: 30 }, heights = new Map(); for (const P of lv.patches) for (const p of (P.props || [])) { const ht = HT[p[0]] || (Parts.CORNERS[p[0]] ? 20 : 0); if (ht) for (const t of Parts.tiles({ k: p[0], x: p[1], y: p[2], len: p[4], rot: p[5] })) heights.set(t[0] + "," + t[1], ht); }
            for (const s of w.sunWins) { const Sn = HallWindow.SUN, toTile = (mx, my) => s.flip ? [s.start + my / 16, s.line + mx / 16] : [s.line + mx / 16, s.start + my / 16], blocked = (mx, my, mz) => { const t = mx / Sn[0]; for (let k = .02; k < 1; k += .03) { const px = mx - k * mx, py = my - k * t * Sn[1], pz = mz - k * t * Sn[2], q = toTile(px, py), ht = heights.get(Math.floor(q[0]) + "," + Math.floor(q[1])); if (ht && pz < ht && pz >= 0) return true; } return false; };
                const far = (s.top + 4) / -Sn[2], side = far * Sn[1]; for (let y = Math.floor(Math.max(0, s.a1 - s.top - s.W)); y < Math.min(bh, s.a1 + (far + s.W + side) / 2 + 8); y++) for (let x = Math.floor(Math.max(0, s.flip ? s.a0 - far : s.a0 - s.W - side - 8)); x < Math.min(bw, s.flip ? s.a0 + s.W + side + 8 : s.a0 + far); x++) { const i0 = y * bw + x, sx = (s.flip ? s.a0 - x : x - s.a0), sy = y - s.a1, isF = mask[i0] === 1 && zb[i0] === s.z, isFur = furniX[i0] !== NO_FURNI && zb[i0] === s.z; let al = 0;
                    if (isF || isFur) { const z0 = isFur ? (heights.get(furniX[i0] + "," + furniY[i0]) || -1) : 0; if (z0 >= 0) { const syf = sy + z0, mx = syf + sx / 2, my = syf - sx / 2; if (mx > 0 && mx < far) { const q = toTile(mx, my), on = !isFur || (Math.floor(q[0]) === furniX[i0] && Math.floor(q[1]) === furniY[i0]), t = mx / Sn[0]; if (on) { const blur = .8 + mx * .07, ty = my - t * Sn[1], tz = z0 - t * Sn[2]; let got = 0; for (const [da, db] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [.7, .7], [-.7, .7], [.7, -.7], [-.7, -.7]]) if (HallWindow.litByWindow(s.W, s.b, s.top, ty + da * blur, tz + db * blur)) got++; if (got && !blocked(mx, my, z0 + .3)) al += .26 * (got / 9) * (1 - .55 * mx / far); } } } }
                    /* the shaft in the air: not over furniture, which stands in it rather than behind it (14 Nov 2026, his pictures: a sofa under a
                       window, and by Lost Property, washed out as if see-through) */
                    if (isF || (wallOwner[i0] && furniX[i0] === NO_FURNI)) for (let z = 8; z < s.top; z += 6) { const sy2 = sy + z, mx2 = sy2 + sx / 2, my2 = sy2 - sx / 2; if (mx2 > 0 && mx2 < far) { const t = mx2 / Sn[0]; if (HallWindow.litByWindow(s.W, s.b, s.top, my2 - t * Sn[1], z - t * Sn[2])) al += .011 * (1 - mx2 / far * .6); } }
                    if (al > 0) { const p = i0 * 4, m = Math.min(.5, al); layer.d[p] = layer.d[p] * (1 - m) + 255 * m; layer.d[p + 1] = layer.d[p + 1] * (1 - m) + 232 * m; layer.d[p + 2] = layer.d[p + 2] * (1 - m) + 170 * m; } } } }
        /* each lit lamp burns bright, whatever the ambient */
        for (const l of lamps) if (!l.free) for (let j = -3; j <= 9; j++) for (let i = -6; i <= 6; i++) { const X = l.x + i, Y = l.y + j + Math.floor(i / 2) * (l.axisY ? -1 : 1) - 6; if (X < 0 || Y < 0 || X >= bw || Y >= bh) continue; }
        const lampLit = [...lampPx.keys()].map(i => [i, layer.d[i * 4], layer.d[i * 4 + 1], layer.d[i * 4 + 2]]);
        /* A sign hangs on its wall, so anything nearer goes over it: furniture on the room's side of that wall, and floor higher than its wall's foot on the line of sight. */
        const maxZ = uneven ? Math.max(...drawList.map(q => q.z)) : 0;
        /* out: how far a blade sign stands out from its wall, in tiles: furniture by the wall stands under it, not in front (9 Nov 2026, his: the Floor 2 sign went behind a rare case) */
        const covered = (x, y, z, line, alongY, out = 0) => {
            const i = y * bw + x; if (line === null) return false;
            if (furniX[i] !== NO_FURNI && (alongY ? furniX[i] : furniY[i]) >= line + out) return true;
            /* a wall of a part that lies wholly in front of this sign's wall */
            const wo = wallOwner[i]; if (wo) { const Q = lv.patches[wo - 1]; if ((alongY ? Q.x0 : Q.y0) > line) return true; }
            if (!uneven) return false;
            for (let h = z + 4; h <= maxZ; h += 4) { const rx = x - gx, ry = y - gy + h, X = Math.floor((rx + 2 * ry) / 32), Y = Math.floor((2 * ry - rx) / 32), c = zAt(X, Y); if (c !== null && c >= h && (cut === null || c <= cut) && (alongY ? X : Y) >= line) return true; }
            return false;
        };
        /* a sign takes the room's light like the wall it hangs on, but its name stays just readable in the dark */
        const SIGN_MIN_LIGHT = .32;
        const signPx = new Set(), onWall = (z, line, alongY, paint, out = 0) => { layer.set = function (x, y, c) { if (x >= 0 && y >= 0 && x < bw && y < bh && covered(x, y, z, line, alongY, out)) return; if (x >= 0 && y >= 0 && x < bw && y < bh) signPx.add(y * bw + x); const L = lightAt(x, y, false, z), keep = SIGN_MIN_LIGHT; Buf.prototype.set.call(layer, x, y, [Math.min(255, c[0] * Math.max(keep, L[0] * dim)), Math.min(255, c[1] * Math.max(keep, L[1] * dim)), Math.min(255, c[2] * Math.max(keep, L[2] * dim))]); }; paint(); delete layer.set; };
        /* the garlands as lit, to put back over the door signs on their walls: the garland hangs in front of a maze's name plate (10 Nov 2026, his) */
        const garLit = [...w.garPx].map(i => [i, layer.d[i * 4], layer.d[i * 4 + 1], layer.d[i * 4 + 2]]);
        if (!cfg.noSigns) for (const s of signs) if (!lv.closed) {
            const g = s.sign || {}, u = g.u || 0, v = g.v || 0, sh = s.alongY ? -1 : 1;
            if (g.hide) continue;                                       // the editor's showing this one live, being dragged
            onWall(s.wallZ, s.wallLine, !!s.alongY, () => signIso(layer, s.s[0] + u, s.s[1] + sh * Math.floor(u / 2) - v, s.name, { alongY: s.alongY, hover: s.hover, max: 14, w: g.w, h: g.h, way: colour }));
        }
        for (const [i, r, g, b2] of garLit) { layer.d[i * 4] = r; layer.d[i * 4 + 1] = g; layer.d[i * 4 + 2] = b2; }
        for (const [i, r, g, b2] of lampLit) { layer.d[i * 4] = r; layer.d[i * 4 + 1] = g; layer.d[i * 4 + 2] = b2; }
        if (!cfg.noSigns && !lv.closed) for (const q of stairPlaques) { if (q.sign.hide) continue; const u = q.sign.u || 0, v = q.sign.blade ? q.sign.v || 0 : 0; onWall(q.z, q.line, false, () => stairPlaque(layer, q.s[0] + u, q.s[1] + Math.floor(u / 2) - v, q.name), q.sign.blade ? 2 : 0); }
        if (cfg.avatar && cfg.avatar.lv === lv.id) { const P = lv.patches.find(q => cfg.avatar.x >= q.x0 && cfg.avatar.x < q.x1 && cfg.avatar.y >= q.y0 && cfg.avatar.y < q.y1) || lv.patches[0]; const zz = P.z; const c = [Math.round((cfg.avatar.x - cfg.avatar.y) * 16) + gx, Math.round((cfg.avatar.x + cfg.avatar.y) * 8) + gy - zz + 8]; if (c[0] >= 0 && c[1] >= 0 && c[0] < bw && c[1] < bh) avL = lightAt(c[0], c[1], true, zz).map(v => Math.min(1.05, v)); w.avS = [c[0], c[1]]; }
        /* the cap of this floor's wall, wherever the floor above asked for it to go: the wallpaper's own repeat, from further down the same column */
        if (lv.noCap) {
            const REPEAT = 18, isVoid = i => { const p = i * 4; return layer.d[p] === VOID[0] && layer.d[p + 1] === VOID[1] && layer.d[p + 2] === VOID[2]; };
            for (const [sx, y0, y1] of lv.noCap) for (let y = y0; y <= y1; y++) {
                if (sx < 0 || sx >= bw || y < 0 || y >= bh) continue;
                const i = y * bw + sx; if (isVoid(i) || furniX[i] !== NO_FURNI || itemPx[i] || portalPx[i] || signPx.has(i) || dadoRailPx.has(i)) continue;
                /* from the plain wallpaper a repeat or more further down: never a picture or poster hung there (9 Nov 2026, his: the Leet Show poster's top showed again above it) */
                /* ...or the wallpaper a garland or a picture covers there, as the fill above takes it (9 Nov scan, renderer 1); never a door's
                   sign or a stair plaque either, drawn just before this: the Floor 2 plaque's bracket showed again above it (14 Nov 2026, his) */
                let yy = y; while (yy <= y1) yy += REPEAT; while (yy < bh && (itemPx[yy * bw + sx] ? !itemUnder.has(yy * bw + sx) : furniX[yy * bw + sx] !== NO_FURNI) || (yy < bh && (lampPx.has(yy * bw + sx) || signPx.has(yy * bw + sx) || portalPx[yy * bw + sx]))) yy += REPEAT; if (yy >= bh) continue;
                const j = yy * bw + sx, under = itemPx[j] && itemUnder.get(j); if (!under && isVoid(j)) continue;
                if (under) { layer.d[i * 4] = under[0]; layer.d[i * 4 + 1] = under[1]; layer.d[i * 4 + 2] = under[2]; continue; }
                layer.d[i * 4] = layer.d[j * 4]; layer.d[i * 4 + 1] = layer.d[j * 4 + 1]; layer.d[i * 4 + 2] = layer.d[j * 4 + 2];
            }
            delete lv.noCap;
        }
        /* A floor tile's stepped edge and the moulding under it can miss each other by a row on every other column, and what's on the floor below shows through the slit. Close them with the moulding's own colour. */
        {
            const isVoid = i => { const p = i * 4; return layer.d[p] === VOID[0] && layer.d[p + 1] === VOID[1] && layer.d[p + 2] === VOID[2]; };
            let slits = 0;
            for (let y = 1; y < bh - 2; y++) for (let x = 0; x < bw; x++) {
                const i = y * bw + x; if (!isVoid(i) || !mask[i - bw]) continue;
                const below = !isVoid(i + bw) ? i + bw : -1; if (below < 0) continue;
                layer.d[i * 4] = layer.d[below * 4]; layer.d[i * 4 + 1] = layer.d[below * 4 + 1]; layer.d[i * 4 + 2] = layer.d[below * 4 + 2]; slits++;
            }
            if (cfg.report) (cfg.report.slits = cfg.report.slits || {})[lv.id || "?"] = slits;
        }
        /* In this view a line of sight climbs as it comes toward you, so of two things on one line the
           higher is always the nearer. Everything on a floor stands lower than the underside of the
           floor above. So the floors are drawn from the top down, and a lower one only ever fills
           what is still empty: it can never paint over anything above it. */
        /* except the giant tree: it rises through the opening of the floor above, so over that floor's back wall the tree stands in front */
        const myOrder = levels.indexOf(lv) + 1, treeOver = w.treePx.length ? new Set(w.treePx) : null;
        for (let p = 0, i = 0; p < layer.d.length; p += 4, i++) {
            if (done[i] && !(treeOver && done[i] === myOrder - 1 && treeOver.has(i))) { const g = w.glowAbove && w.glowAbove.get(i); if (g && done[i] !== myOrder) { out.d[p] = Math.min(255, out.d[p] + g[0]); out.d[p + 1] = Math.min(255, out.d[p + 1] + g[1]); out.d[p + 2] = Math.min(255, out.d[p + 2] + g[2]); } continue; }
            if (layer.d[p] === VOID[0] && layer.d[p + 1] === VOID[1] && layer.d[p + 2] === VOID[2]) continue;
            out.d[p] = layer.d[p]; out.d[p + 1] = layer.d[p + 1]; out.d[p + 2] = layer.d[p + 2]; done[i] = myOrder;
        }
    }
    return { report: levels.report, b: out, view, at: (x, y, z) => { const c = at(x, y, z); return [c[0] - view[0], c[1] - view[1]]; }, cfg, avL, avS: w.avS, doors: ni };
}
var w_total = 0;

function shot(world, px, py, vw, vh, zoom, o) {
    o = o || {};
    const qw = Math.ceil(vw / zoom), qh = Math.ceil(vh / zoom), cx = px - (qw >> 1), cy = py - (qh >> 1);
    const raw = world.b.crop(cx, cy, qw, qh);
    let out; if (zoom === 1) out = raw; else if (o.full) out = raw.scale2x(); else { out = new Buf(qw * zoom, qh * zoom); out.paste(raw, 0, 0, zoom); }
    const a = world.cfg.avatar;
    if (a && zoom === 2 && !world.cfg.avatarS && world.avS) {
        const im = avatarFile("m", a.dir, a.action || "std", a.frame || 0), fx = (world.avS[0] - cx) * 2, fy = (world.avS[1] - cy) * 2;
        for (let j = -5; j <= 5; j++) for (let i = -18; i <= 18; i++) if (i * i / 324 + j * j / 25 < 1 && (i + j) % 2 === 0) { const X = fx + i, Y = fy + j; if (X >= 0 && Y >= 0 && X < out.w && Y < out.h) out.set(X, Y, out.get(X, Y).map(v => v * .55)); }
        const x0 = fx - (im.w >> 1), y0 = fy - im.h + 11, f = world.avL.map(v => Math.max(.45, v));
        for (let j = 0; j < im.h; j++) for (let i = 0; i < im.w; i++) { const q = (j * im.w + i) * 4; if (im.rgba[q + 3] < 128) continue; out.set(x0 + i, y0 + j, [Math.min(255, im.rgba[q] * f[0]), Math.min(255, im.rgba[q + 1] * f[1]), Math.min(255, im.rgba[q + 2] * f[2])]); }
    }
    return out;
}
module.exports = { H2_TABLES, scrawlPixels, scrawlOpacity, SCRAWL_PENS, SCRAWL_MAX, rugParts: () => ({ CORNER, RUG }), smallGlobe, lift, recolour, drawPortal, portalArt, build, shot, plan, fromMap, WAYS, LIGHTS, LAMP_STYLES, signIso, stairPlaque, customSign, plaqueWidth, PLAQUE, floorLamp, H, Buf };

} };
MODULES["floor-lamps.js"] = { dir: "/site/tools/hallway-editor/render", run: function (module, exports, require, __dirname) {
/* The floor lamps. Each part is a real turned shape: a radius at every height, spun round the lamp's upright and seen
   from the room's own 2:1 view. Every pixel works out which way that surface faces and takes a tone from a hand-made
   ramp, so curves, pleats and panes wrap round the form; the black line goes round the finished silhouette last, so it
   never breaks. About as tall as a Habbo (50px) with a foot narrower than a tile. Drawn on a small grid, then handed
   over with each pixel marked as glowing or not: a lit shade makes its own light and the room's lighting leaves it. */
"use strict";
const fs = require("fs"), path = require("path");
const hex = h => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
const ramp = s => s.split(" ").map(hex);
const R = {
    brass: ramp("2e1a07 4a2c0c 6b4412 8e601a b5842a d9aa44 f0cd78 fff0bd"),
    bronze: ramp("140b06 21130a 321d10 472b18 5f3c23 7c5232 a07448 cfa679"),
    antique: ramp("24130a 3a2110 54321a 6e4524 8c5c30 ab7a44 cc9f66 eed09c"),
    shadeLit: ramp("a8622a c67f38 e0a050 f2bd6e fbd58f ffe6ae fff2cd fffbe8"),
    shadeOff: ramp("7d6a4c 94805e aa9672 bdaa86 cdbb98 dccba9 e8d9ba f2e7cd"),
    trimLit: ramp("5e3410 8a5418 b57c28 d9a440 f4cc70"),
    trimOff: ramp("3f2a10 5c3e16 7c5620 9c7230 bc9244"),
    alabLit: ramp("b56f30 d08a42 e8a95c f6c67e ffdd9e ffecbf fff6da fffdf0"),
    alabOff: ramp("8a7a60 a09078 b5a68e c6b9a2 d5cab5 e2d9c7 ece5d6 f6f1e6"),
    inLit: ramp("e8b56c f6cf8c ffe2ad fff1cf fffae8 ffffff"),
    inOff: ramp("7c6a4e 8f7c5e a18f70 b3a182 c4b394 d3c4a8")
};
/* a tone from 0 to 1 on a ramp */
const pick = (r, t) => r[Math.max(0, Math.min(r.length - 1, Math.round(t * (r.length - 1))))];
const LIGHT = [-.58, .62, .53], VIEW = [0, .45, .89];
const norm = v => { const m = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / m, v[1] / m, v[2] / m]; };
const HALF = norm([LIGHT[0] + VIEW[0], LIGHT[1] + VIEW[1], LIGHT[2] + VIEW[2]]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

function canvas() {
    const W = 64, H = 84, OX = 32, OY = 72, col = new Array(W * H).fill(null), glow = new Uint8Array(W * H), cell = new Int32Array(W * H);
    const at = (x, y) => { const X = x + OX, Y = y + OY; return X < 0 || Y < 0 || X >= W || Y >= H ? -1 : Y * W + X; };
    const put = (x, y, c, g, id) => { const i = at(x, y); if (i < 0) return; col[i] = c; glow[i] = g ? 1 : 0; cell[i] = id || 0; };
    /* spin a radius round the upright, from height h0 up to h1. Higher points go on last: of two on a line of sight the higher is nearer. */
    const spin = (h0, h1, rf, shade) => {
        for (let h = h0; h <= h1 + 1e-6; h += .125) {
            const t = h1 > h0 ? (h - h0) / (h1 - h0) : 0, r = rf(t); if (r <= 0) continue;
            const dt = .02, dr = (rf(Math.min(1, t + dt)) - rf(Math.max(0, t - dt))) / (dt * 2 * Math.max(.5, h1 - h0));
            for (let i = -Math.floor(r); i <= Math.floor(r); i++) {
                const s = i / r, c = Math.sqrt(Math.max(0, 1 - s * s)), n = norm([s, -dr, c]);
                const y = Math.round(-h + r / 2 * c), o = shade({ s, c, n, t, h, i, r });
                if (o) put(i, y, o.c || o, o.g, o.id);
            }
        }
    };
    /* a flat ring or disc looking up at you */
    const disc = (h, r, shade) => {
        const ry = r / 2, Y0 = Math.round(-h);
        for (let j = -Math.ceil(ry); j <= Math.ceil(ry); j++) for (let i = -Math.ceil(r); i <= Math.ceil(r); i++) {
            const e = (i * i) / (r * r) + (j * j) / (ry * ry); if (e > 1.02) continue;
            const o = shade(i, j, e); if (o) put(i, Y0 + j, o.c || o, o.g, o.id);
        }
    };
    /* a dark line along the front of an edge, where one part sits on another */
    const crease = (h, r, c) => { for (let i = -Math.floor(r); i <= Math.floor(r); i++) { const s = i / r, y = Math.round(-h + r / 2 * Math.sqrt(1 - s * s)), k = at(i, y); if (k >= 0 && col[k]) { col[k] = c; glow[k] = 0; } } };
    /* lead between panes: wherever two panes meet, one pixel of it */
    const leadLines = (c) => {
        for (let Y = 0; Y < H - 1; Y++) for (let X = 0; X < W - 1; X++) {
            const i = Y * W + X, id = cell[i]; if (!id || !col[i]) continue;
            const a = cell[i + 1], b = cell[i + W];
            if ((a && a !== id) || (b && b !== id)) { col[i] = c; glow[i] = 0; }
        }
    };
    /* the black line round the outside */
    const outline = () => {
        const add = [];
        for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
            if (col[Y * W + X]) continue;
            const f = (a, b) => a >= 0 && b >= 0 && a < W && b < H && col[b * W + a];
            if (f(X - 1, Y) || f(X + 1, Y) || f(X, Y - 1) || f(X, Y + 1)) add.push(Y * W + X);
        }
        for (const i of add) col[i] = [0, 0, 0];
    };
    return { W, H, OX, OY, col, glow, spin, disc, crease, leadLines, outline, putPx: put };
}

/* polished metal: light on the left, a dark band turning away, a little light thrown back at the far edge */
const metal = (r, k = 0) => ({ s, n }) => {
    const d = dot(n, LIGHT), sp = Math.pow(Math.max(0, dot(n, HALF)), 22);
    const back = s > .82 ? .14 : 0;
    return pick(r, .3 + .36 * d + .62 * sp + back + k);
};
const lerp = (a, b, t) => a + (b - a) * t, sine = t => Math.sin(t * Math.PI), ease = t => t * t * (3 - 2 * t);

/* the foot, the same family on each: a moulded edge, a swelling dome, a neck. ribs: the bronze one's rib work */
function foot(g, r, ribs) {
    const m = metal(r);
    g.spin(0, 1.5, () => 6.5, m);
    g.disc(1.5, 6.5, (i, j, e) => e > .68 ? pick(r, i + j < 0 ? .86 : .5) : null);
    g.crease(1.5, 5.1, r[1]);
    g.spin(1.5, 4.5, t => lerp(5.2, 1.7, ease(t)), ribs ? q => { const v = Math.cos(Math.asin(q.s) * ribs); return pick(r, .26 + .36 * dot(q.n, LIGHT) + (v > .35 ? .22 : v < -.35 ? -.1 : 0)); } : m);
    g.spin(4.5, 6, t => 1.7 + .9 * sine(t), m);
    g.crease(4.5, 1.8, r[1]);
}
function collar(g, r, h, rad, tall = 2) {
    g.spin(h, h + tall, t => lerp(rad - .6, rad, sine(t)), metal(r, .05));
    g.crease(h, rad - .6, r[0]);
}

function hotel(g, off) {
    const r = R.brass, stem = metal(r);
    foot(g, r);
    g.spin(6, 13, () => 1.5, stem);
    g.spin(13, 20, t => 1.5 + 1.7 * sine(Math.pow(t, .8)), stem);                 // a turned vase in the stem
    g.crease(13, 1.5, r[1]); g.crease(20, 1.5, r[1]);
    g.spin(20, 29, () => 1.5, stem);
    collar(g, r, 23, 2.6);
    g.spin(29, 34, t => lerp(1.5, 2.6, t), stem);
    /* the shade. Light from the bulb is brightest level with it, and pleats wrap round the drum, closing up at the sides */
    const SH = off ? R.shadeOff : R.shadeLit, TR = off ? R.trimOff : R.trimLit, H0 = 33, H1 = 45, RB = 9.5, RT = 6;
    g.spin(H0, H1, t => lerp(RB, RT, t), ({ s, n, t }) => {
        const th = Math.asin(s), pleat = Math.cos(th * 15);
        if (t < .09 || t > .94) return { c: pick(TR, .5 + (s < 0 ? .3 : -.12) * (1 - Math.abs(s)) - .42 * Math.max(0, s) + (Math.abs(pleat) > .8 && t < .09 ? .1 : 0)), g: !off };
        if (t < .15 || t > .89) return { c: pick(SH, off ? .34 : .24), g: !off };
        if (off) return { c: pick(SH, .54 + .48 * dot(n, LIGHT) + .1 * pleat), g: false };
        const bulb = Math.exp(-((s * s) / .55 + ((t - .42) * (t - .42)) / .28));
        return { c: pick(SH, .08 + .84 * bulb + .1 * pleat - .12 * Math.max(0, s)), g: true };
    });
    /* the open top: the rim, the far wall of the shade lit inside, the top of the bulb, and a finial on its pin */
    const I = off ? R.inOff : R.inLit;
    g.disc(H1 + .5, RT, (i, j, e) => e > .62 ? { c: pick(TR, i + j < 0 ? 1 : .55), g: !off } : { c: pick(I, off ? .2 + .5 * (1 - e) : .25 + .75 * (1 - e)), g: !off });
    g.spin(H1, H1 + 2.5, () => .9, ({ s }) => pick(R.bronze, s < 0 ? .7 : .5));
    g.spin(H1 + 2.5, H1 + 4.5, t => 1.1 * Math.sqrt(Math.max(0, 1 - (2 * t - 1) * (2 * t - 1))) + .4, metal(r, .1));
    g.outline();
    return 38;
}

function torch(g, off) {
    const r = R.brass, stem = metal(r);
    foot(g, r);
    g.spin(6, 20, t => lerp(1.5, 1.1, t), stem);
    g.spin(20, 24, t => 1.2 + 1.5 * Math.sqrt(Math.max(0, 1 - (2 * t - 1) * (2 * t - 1))), stem);        // a turned ball halfway up
    g.crease(20, 1.2, r[1]); g.crease(24, 1.2, r[1]);
    g.spin(24, 34, t => lerp(1.1, 1.3, t), stem);
    /* a flared cup that carries the bowl */
    g.spin(33, 37, t => lerp(1.3, 3.2, t * t), metal(r, .06));
    /* the bowl: alabaster, its flutes running up and opening out; the light comes through it from inside */
    const A = off ? R.alabOff : R.alabLit, H0 = 36, H1 = 47, RB = 2.8, RT = 10;
    const bowl = t => lerp(RB, RT, Math.pow(t, .8));
    g.spin(H0, H1, bowl, ({ s, n, t }) => {
        const flute = Math.cos(Math.asin(s) * 12), band = (t * 9 + Math.sin(s * 4) * .9) % 3 < .34;       // a faint vein through the stone
        if (off) return { c: pick(A, .36 + .5 * dot(n, LIGHT) + .1 * flute - (band ? .05 : 0)), g: false };
        return { c: pick(A, .04 + .58 * t + .15 * flute - .2 * Math.max(0, s) + .12 * (1 - Math.abs(s)) - (band ? .05 : 0)), g: true };
    });
    /* the rim in brass, and inside it the far wall of the bowl going up to white over the bulb */
    const I = off ? R.inOff : R.inLit;
    g.disc(H1 + .5, RT + .4, (i, j, e) => {
        if (e > .74) return { c: pick(r, i + j < 0 ? .86 : j > 0 ? .44 : .62), g: !off };
        const e2 = e / .74, far = j < 0 ? .12 : -.1;
        return { c: pick(I, off ? .1 + .6 * (1 - e2) : .02 + 1.1 * (1 - e2) + far), g: !off };
    });
    g.outline();
    return 45;
}

const JEWEL = { ruby: "d8402a", garnet: "a92a22", amber: "f2a033", honey: "ffcd62", cream: "ffe6a8", emerald: "379c5e", moss: "6c9a3a", teal: "2c8a78" };
/* The same family as the globe: its square foot and straight pole in the same antique metal, in clean upright bands. The shade is a plain dome of a few large panes,
   amber above a ruby border, each a clean run of tone with one thin line of lead between. Tones go by how far across the dome you are, like the metal, so nothing speckles. */
const GLASS = {
    amberLit: ramp("c47a2c e09a3e f4bd62 ffd98e ffecbc"), rubyLit: ramp("7c241c a43428 c84c38 e06c52 f08a6c"),
    amberOff: ramp("5a3a1c 75502a 916a38 ab854c c4a266"), rubyOff: ramp("3c1612 56211a 702e24 8a3e30 a35240")
};
function tiffany(g, off) {
    const r = R.antique, m = clean(r), LEAD = hex("2a170b");
    block(g, r, 0, 2, 6); block(g, r, 2, 3, 3);
    g.spin(3, 31, () => 1, m);
    const H0 = 30, H1 = 40, RD = 10, A = off ? GLASS.amberOff : GLASS.amberLit, B = off ? GLASS.rubyOff : GLASS.rubyLit, BORDER = 3.4, TIER = 6.6;
    const dome = t => RD * Math.pow(Math.max(0, 1 - Math.pow(t, 2.8)), .5);
    g.spin(H0, H1, dome, ({ s, h, i, r: rad }) => {
        const up = h - H0;
        if (up < .9) return pick(r, bandAt(s));                                                       // the metal rim
        if (Math.abs(up - BORDER) < .5 || Math.abs(up - TIER) < .5) return { c: LEAD, g: false };      // the lead between the rows
        /* the panes staggered row on row: two seams in the big row, one above it */
        const row = up < BORDER ? 0 : up < TIER ? 1 : 2, seams = row === 1 ? [-.46, .46] : row === 2 ? [0] : [-.72, 0, .72];
        if (seams.some(q => i === Math.round(q * rad))) return { c: LEAD, g: false };
        const cross = 1 - s * s, shade = off ? bandAt(s) * .9 + .12 : .12 + .88 * cross - .14 * Math.max(0, s);
        return { c: pick(row === 0 ? B : A, row === 0 ? shade - .2 : shade), g: !off };
    });
    /* the crown and a plain knob, in the base's metal */
    g.spin(H1 - 1.5, H1 + .5, t => lerp(3.4, 2.6, t), m);
    g.disc(H1 + .5, 2.6, (i, j) => pick(r, i + j < 0 ? .9 : .6));
    g.outline();
    return 34;
}

/* A low lamp, half the uplighter's height, with a round glass globe. Built from the floor up the way a real one is: a weighted foot with a
   moulded edge, a raised boss the pole screws into with a flange round its base, the pole, then a turned socket with a gallery ring that
   the globe sits in. A sphere is round from every angle, so the globe is a true circle, not a squashed ellipse. */
const GLOBE_LIT = ramp("c98a48 e0a662 f2c488 fbdba8 ffeac6 fff4dd fffaee ffffff"), GLOBE_OFF = ramp("6f6a68 8a8583 a39f9c b9b5b1 ccc8c3 dcd9d4 ebe9e5 ffffff");
/* Clean metal for small turned parts: the tone goes by how far across the part you are, in even upright bands, and a surface sloping up to you is a step lighter.
   Lighting each pixel by its true angle looks mottled at this size, which is what made the first base look amateur. */
const BANDS = [[-1, .34], [-.82, .62], [-.5, .98], [-.22, .78], [.12, .54], [.5, .34], [.84, .18], [1, .3]];
const bandAt = s => { for (let i = 1; i < BANDS.length; i++) if (s <= BANDS[i][0]) { const [x0, a0] = BANDS[i - 1], [x1, a1] = BANDS[i]; return a0 + (a1 - a0) * (s - x0) / (x1 - x0); } return .3; };
const clean = (r, k = 0) => ({ s, n }) => pick(r, bandAt(s) + k + Math.max(0, n[1]) * .16);
/* Straight lines only: he found curved bases too curvy. Flat rounds and straight sides, every part a plain turned shape. */
/* a square block on the 2:1 slant: light top, lit left face, shaded right face, and a bright line along the top's front edges */
function block(g, r, h0, h1, w) {
    for (let x = -w; x <= w; x++) {
        const dy = Math.floor((w - Math.abs(x)) / 2), edge = -h1 + dy;
        for (let y = -h1 - dy; y < edge; y++) g.putPx(x, y, pick(r, x + y + h1 < 0 ? .72 : .62));
        g.putPx(x, edge, pick(r, x <= 0 ? .95 : .7));
        for (let y = edge + 1; y <= -h0 + dy; y++) g.putPx(x, y, pick(r, x < 0 ? .46 : x === 0 ? .36 : .2));
    }
}
const cup = (g, m, from) => g.spin(from, 13, t => lerp(1, 2.5, t), m);
const GLOBE_BASES = {
    /* a square foot in two steps, so its edges run straight along the floor's own lines, and a straight pole */
    square(g, r, m) {
        block(g, r, 0, 2, 6); block(g, r, 2, 3, 3);
        g.spin(3, 11, () => 1, m);
        cup(g, m, 11);
    }
};
const GLOBE = { base: "square", metal: "antique" };
function globe(g, off, opt) {
    const o = opt || GLOBE, r = R[o.metal], m = clean(r);
    GLOBE_BASES[o.base](g, r, m);
    /* the globe, a true circle: light from inside when lit, frosted glass with a highlight when not */
    const RAD = 5.5, CY = 18.5;
    const X0 = -Math.ceil(RAD), Y0 = -Math.ceil(RAD);
    for (let j = Y0; j <= -Y0; j++) for (let i = X0; i <= -X0; i++) {
        const dd = i * i + j * j; if (dd > RAD * RAD) continue;
        const nx = i / RAD, ny = -j / RAD, nz = Math.sqrt(Math.max(0, 1 - dd / (RAD * RAD))), n = [nx, ny, nz], d = dot(n, LIGHT), sp = Math.pow(Math.max(0, dot(n, HALF)), 40);
        let c;
        if (off) c = pick(GLOBE_OFF, .14 + .5 * Math.max(0, d * .5 + .5) + .22 * nz + (sp > .5 ? .5 : 0));
        else c = pick(GLOBE_LIT, .02 + .86 * nz * nz + .12 * Math.max(0, d) - .08 * Math.max(0, nx));
        g.putPx(i, Math.round(-CY) + j, c, true);        // out of the room's lighting either way, which would speckle its smooth shading
    }
    /* the gallery ring holding it, in front of the globe's foot */
    g.spin(13, 14.5, t => lerp(2.8, 3.2, t), metal(r, .1));
    g.crease(13, 2.8, r[0]);
    g.disc(14.5, 3.2, (i, j, e) => j < 0 ? null : e > .55 ? pick(r, i < 0 ? .95 : .6) : null);
    g.outline();
    return 18;
}
const STYLES = { hotel: "Hotel drum", torch: "Uplighter", tiffany: "Stained glass", globe: "Globe" };
const KINDS = { hotel, torch, tiffany, globe };

/* a glowing colour, seen through a shade lit in a colour you chose: the dark of it takes the colour, the brightest stays nearly white */
function tintGlow(c, code) {
    const t = hex(String(code).replace(/^#/, "")), l = (c[0] * .3 + c[1] * .59 + c[2] * .11) / 255, hot = Math.pow(l, 7) * .55;
    return t.map(v => Math.min(255, Math.round(v * (.28 + .86 * l) * (1 - hot) + 255 * hot)));
}
/* The globe lamp is his to draw: art/lamps/globe-lamp.png, lit on the left half, off on the right, at the size it appears. Save over it and the map updates.
   Without a readable file, it falls back on the drawn one. */
const { readPng } = require("../../png-decode.js");
const SHEET = path.join(__dirname, "..", "art", "lamps", "globe-lamp.png"), GLOBE_FOOT_UP = 6, GLOBE_MID = 18, GLOBE_RAD = 5.5, RING_TOP = -13;
let sheet = null;
function globeSheet() {
    try {
        const at = fs.statSync(SHEET).mtimeMs;
        if (!sheet || sheet.at !== at) { const im = readPng(SHEET); sheet = { at, im, memo: new Map() }; }
    } catch (e) { /* half-saved or missing: keep what we had */ }
    return sheet;
}
function pixelsFromSheet(sh, off, colour) {
    const k = (off ? "off" : "lit") + (colour && !off ? colour : ""); if (sh.memo.has(k)) return sh.memo.get(k);
    const { im } = sh, FW = im.w >> 1, OX = FW >> 1, OY = im.h - GLOBE_FOOT_UP, list = [], x0 = off ? FW : 0;
    for (let y = 0; y < im.h; y++) for (let x = 0; x < FW; x++) {
        const q = (y * im.w + x0 + x) * 4; if (im.rgba[q + 3] < 128) continue;
        const dx = x - OX, dy = y - OY, c = [im.rgba[q], im.rgba[q + 1], im.rgba[q + 2]];
        /* the glass makes its own light; the metal ring across its foot doesn't */
        const glass = Math.hypot(dx, dy + GLOBE_MID) <= GLOBE_RAD && dy < RING_TOP && !(dy === RING_TOP - 1 && Math.abs(dx) > 2);
        list.push([dx, dy, glass && colour && !off ? tintGlow(c, colour) : c, glass]);
    }
    const v = { list, lightH: 18 }; sh.memo.set(k, v); return v;
}
/* The globe wall light is his to draw too: art/lamps/globe-wall-light.png, 32x24 frames, top row lit, bottom row off, left frame for a wall or face looking left, right frame looking right.
   The point on the wall is at (16, 14) in each frame. */
const WALL_SHEET = path.join(__dirname, "..", "art", "lamps", "globe-wall-light.png");
/* and from behind, for the faces of a pillar turned away from you: globe-wall-light-back.png, the same layout with the fixing point at (16, 17). The pillar hides the plate. */
const BACK_SHEET = path.join(__dirname, "..", "art", "lamps", "globe-wall-light-back.png");
const wallSheets = new Map();
function wallLight(out, off, colour, back) {
    const file = back ? BACK_SHEET : WALL_SHEET; let wallSheet = wallSheets.get(file);
    try {
        const at = fs.statSync(file).mtimeMs;
        if (!wallSheet || wallSheet.at !== at) { const im = readPng(file); wallSheet = { at, im, memo: new Map() }; wallSheets.set(file, wallSheet); }
    } catch (e) { /* half-saved or missing: keep what we had */ }
    if (!wallSheet) return null;
    const k = out + (off ? "off" : "lit") + (colour && !off ? colour : ""); if (wallSheet.memo.has(k)) return wallSheet.memo.get(k);
    const OY = back ? 17 : 14, GY = back ? 10 : 6, { im } = wallSheet, FW = 32, FH = 24, x0 = out < 0 ? 0 : FW, y0 = off ? FH : 0, list = [];
    for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
        const X = x0 + x, Y = y0 + y; if (X >= im.w || Y >= im.h) continue;
        const q = (Y * im.w + X) * 4; if (im.rgba[q + 3] < 128) continue;
        const dx = x - 16, dy = y - OY, c = [im.rgba[q], im.rgba[q + 1], im.rgba[q + 2]], glass = Math.hypot(dx - out * 8, dy + GY) <= 3.5;
        list.push([dx, dy, glass && colour && !off ? tintGlow(c, colour) : c, glass]);
    }
    wallSheet.memo.set(k, list); return list;
}
/* The wall light is his to draw as well: art/lamps/wall-light.png, 40x40 frames, top row lit, bottom row off, left frame for a back wall, right frame for a left wall, with the point on the wall at (20, 25).
   The shade is whatever sits above the cup, out at the end of the arm: that part makes its own light and takes a light's colour. */
const SCONCE_SHEET = path.join(__dirname, "..", "art", "lamps", "wall-light.png");
let sconceSheet = null;
function sconce(out, off, colour) {
    try {
        const at = fs.statSync(SCONCE_SHEET).mtimeMs;
        if (!sconceSheet || sconceSheet.at !== at) sconceSheet = { at, im: readPng(SCONCE_SHEET), memo: new Map() };
    } catch (e) { /* half-saved or missing: keep what we had */ }
    if (!sconceSheet) return null;
    const k = out + (off ? "off" : "lit") + (colour && !off ? colour : ""); if (sconceSheet.memo.has(k)) return sconceSheet.memo.get(k);
    const { im } = sconceSheet, FW = 40, FH = 40, x0 = out < 0 ? 0 : FW, y0 = off ? FH : 0, list = [];
    for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
        const X = x0 + x, Y = y0 + y; if (X >= im.w || Y >= im.h) continue;
        const q = (Y * im.w + X) * 4; if (im.rgba[q + 3] < 128) continue;
        const dx = x - 20, dy = y - 25, c = [im.rgba[q], im.rgba[q + 1], im.rgba[q + 2]], glass = !off && dy <= -5 && Math.abs(dx - out * 11) <= 8;
        list.push([dx, dy, glass && colour ? tintGlow(c, colour) : c, glass]);
    }
    sconceSheet.memo.set(k, list); return list;
}
const memo = new Map();
/* every pixel of one design, off or lit: [dx, dy, [r, g, b], glowing], and how far up its light sits */
/* The globe table lamp is his to draw: art/lamps/globe-table-lamp.png, the lit lamp on the left and the same lamp off on the right, any size
   (8 Nov 2026). Each stands on the bottom tip of its base, four pixels below which is the point it stands on. What's different between the two
   is what makes the light, and takes a light's colour. Without a readable file it falls back on the drawn one (tableGlobeDrawn). */
const TABLE_SHEET = path.join(__dirname, "..", "art", "lamps", "globe-table-lamp.png");
let tableSheet = null;
function tableGlobe(off, colour) {
    try {
        const at = fs.statSync(TABLE_SHEET).mtimeMs;
        if (!tableSheet || tableSheet.at !== at) {
            const im = readPng(TABLE_SHEET), used = x => { for (let y = 0; y < im.h; y++) if (im.rgba[(y * im.w + x) * 4 + 3] >= 128) return true; return false; }, runs = [];
            for (let x = 0; x < im.w; x++) if (used(x)) { const r = runs[runs.length - 1]; if (r && r[1] === x - 1) r[1] = x; else runs.push([x, x]); }
            /* the two lamps: the first and last stretch of columns with anything in them (a gap inside one lamp joins back up) */
            const lit = [runs[0][0], runs.length > 1 ? runs[Math.floor(runs.length / 2) - 1 + (runs.length % 2)][1] : runs[0][1]], offR = runs.length > 1 ? [runs[Math.ceil(runs.length / 2)][0], runs[runs.length - 1][1]] : lit;
            const foot = ([x0, x1]) => { for (let y = im.h - 1; y >= 0; y--) for (let x = x0; x <= x1; x++) if (im.rgba[(y * im.w + x) * 4 + 3] >= 128) return [x, y]; return [x0, im.h - 1]; };
            tableSheet = { at, im, lit, off: offR, litFoot: foot(lit), offFoot: foot(offR), memo: new Map() };
        }
    } catch (e) { /* half-saved or missing: keep what we had */ }
    if (!tableSheet) return tableGlobeDrawn(off, colour);
    const k = (off ? "off" : "lit") + (colour && !off ? colour : ""), sh = tableSheet; if (sh.memo.has(k)) return sh.memo.get(k);
    const { im } = sh, [x0, x1] = off ? sh.off : sh.lit, [fx, fy] = off ? sh.offFoot : sh.litFoot, OY = fy - 4, list = [];
    const at = (x, y) => { if (x < 0 || y < 0 || x >= im.w || y >= im.h) return null; const q = (y * im.w + x) * 4; return im.rgba[q + 3] >= 128 ? [im.rgba[q], im.rgba[q + 1], im.rgba[q + 2]] : null; };
    let top = 0, glowSum = 0, glowN = 0;
    for (let y = 0; y < im.h; y++) for (let x = x0; x <= x1; x++) {
        const c = at(x, y); if (!c) continue;
        const dx = x - fx, dy = y - OY, twin = at(off ? sh.litFoot[0] + dx : sh.offFoot[0] + dx, (off ? sh.litFoot[1] : sh.offFoot[1]) - 4 + dy);
        const glass = !off && !!twin && (twin[0] !== c[0] || twin[1] !== c[1] || twin[2] !== c[2]) && c[0] + c[1] + c[2] > 300;
        if (glass) { glowSum += dy; glowN++; } top = Math.min(top, dy);
        list.push([dx, dy, glass && colour ? tintGlow(c, colour) : c, glass]);
    }
    const v = { list, lightH: glowN ? Math.round(-glowSum / glowN) : Math.round(-top * .6) }; sh.memo.set(k, v); return v;
}
/* the table lamp: the globe lamp's own globe, gallery ring and cup from his drawing, on a low foot and a short stem instead of the pole */
function tableGlobeDrawn(off, colour) {
    const k = "tableglobe" + (off ? "|off" : "|lit") + (colour || ""); if (memo.has(k)) return memo.get(k);
    const sh = globeSheet(), top = sh ? pixelsFromSheet(sh, off, colour).list : pixels("globe", off, colour, GLOBE).list, LIFT = 6, px = new Map(), r = R.antique;
    for (const [dx, dy, c, g] of top) if (dy <= -11) px.set(dx + "," + (dy + LIFT), [dx, dy + LIFT, c, g]);
    const put = (x, y, t) => px.set(x + "," + y, [x, y, pick(r, t), false]);
    /* the foot: a flat round, its top lit, its front edge in shade */
    for (const [y, w, t] of [[0, 3, .3], [-1, 4, .5], [-2, 3, .8]]) for (let x = -w; x <= w; x++) put(x, y, x < 0 ? t + .12 : t);
    /* the stem, up to the cup */
    for (let y = -3; y >= -5; y--) { put(-1, y, .9); put(0, y, .6); put(1, y, .35); }
    /* a black line round the outside, as every piece has */
    const out = [...px.values()], has = (x, y) => px.has(x + "," + y), line = [];
    for (const [x, y] of out) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!has(x + a, y + b)) line.push([x + a, y + b, [0, 0, 0], false]);
    const seen = new Set(), list = [...out]; for (const q of line) { const kk = q[0] + "," + q[1]; if (seen.has(kk) || has(q[0], q[1])) continue; seen.add(kk); list.push(q); }
    const v = { list, lightH: 18 - LIFT }; memo.set(k, v); return v;
}
function pixels(kind, off, colour, opt) {
    if (kind === "tableglobe") return tableGlobe(off, colour);
    if (kind === "globe" && !opt) { const sh = globeSheet(); if (sh) return pixelsFromSheet(sh, off, colour); }
    const k = kind + (off ? "|off" : "|lit") + (colour && !off && kind !== "tiffany" ? colour : "") + JSON.stringify(opt || (kind === "globe" ? GLOBE : 0));
    if (memo.has(k)) return memo.get(k);
    const g = canvas(), lightH = KINDS[kind](g, off, opt), list = [];
    for (let Y = 0; Y < g.H; Y++) for (let X = 0; X < g.W; X++) { const c = g.col[Y * g.W + X]; if (c) { const lit = !!g.glow[Y * g.W + X]; list.push([X - g.OX, Y - g.OY, lit && colour && kind !== "tiffany" ? tintGlow(c, colour) : c, lit]); } }
    const v = { list, lightH };
    memo.set(k, v);
    return v;
}
module.exports = { STYLES, pixels, tintGlow, wallLight, sconce, GLOBE, GLOBE_LIT, GLOBE_OFF };

} };
MODULES["edge-items.js"] = { dir: "/site/tools/hallway-editor/render", run: function (module, exports, require, __dirname) {
/* Railings along the edge of a floor, painted with the editor's brush.
   Stored per tile of edge, l.edgeItems [{ s, axis, line, t, in }]: axis "x" runs along x on line y = line, axis "y" along y on line x = line, like walls.
   in: which way the tile it stands on lies, +1 towards a higher line number, -1 towards a lower one. Touching tiles join into one run; on small steps a run climbs with them.
   Drawn by hand. A post is a fixed pixel stamp, always upright whatever the floor does, so it can't shear on a slope; the rail is four rows laid column by column
   along an exact straight line: dark line, side, lit top, dark line. */
(function () {
"use strict";
const rgb = h => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
const paint = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, rgb(v)]));
const STYLES = { wood: "Dark oak rail", gold: "Bronze rail", silver: "Silver rail" };
/* posts from the floor up; '.' is see-through, the light falls from the left */
const LOOK = {
    wood: {
        c: paint({ K: "120a05", h: "a87c4a", l: "8e6638", m: "5e3e22", d: "432a16", e: "2e1c0e" }), grain: true,
        post: [
            ".KKKK.", "KmmddK", "KhlmdK",
            ".KldK.", ".KldK.", ".KldK.", ".KldK.", ".KldK.", ".KldK.", ".KldK.", ".KldK.",
            "KmmddK", "KhlmdK",
            ".KldK.", ".KldK.", ".KldK.", ".KldK.", ".KldK.", ".KmdK.",
            "..KK..", ".KmdK.", ".KhlK.", "..KK.."
        ]
    },
    /* Gold is bronze now (16 Nov 2026, his own drawing, railing-gold-post.png): the rope barrier's brass, a round flared foot, a slim
       shaft and a ball on top, outlined in black; the rail one flat bar, black above and below. Stored as "gold", so every gold railing
       already laid takes it. 8 across. */
    gold: {
        c: paint({ K: "000000", b: "6e4524", c: "3a2110", d: "ab7a44", e: "8c5c30", f: "54321a" }), rail: 16, railUp: { x: .5, y: 1 }, bar: { K: "K", lit: "e", side: "b" }, flipX: true,
        post: ["...KK...", ".KKbcKK.", "KbbddccK", "KddeeddK", "KbebfeeK", ".KKbfKK.", "..KbfK..", "..KbfK..", "..KbfK..", "..KbfK..", "..KbfK..", "..KbfK..", "..KbfK..", "..KbfK..", "..KbfK..", "..KbfK..", "..KbfK..", "..KbfK..", "..KbfK..", "..KbfK..", "..KdfK..", "...KK...", "..KbcK..", ".KebbcK.", ".KdebbK.", "..KddK..", "...KK..."]
    },
    /* Silver (16 Nov 2026, his drawing, railing-wood-post.png made over): the same shape as the oak's, a collar half way, a ball on top. */
    silver: {
        c: paint({ K: "000000", b: "444444", c: "a0a0a0", d: "b6b6b6", e: "cbcbcb", f: "120a05", g: "6d6d6d", h: "858585" }), rail: 15, bar: { K: "f", lit: "c", side: "g" },
        post: [".KKKKKK.", "KbcddcbK", "KefcgfdK", ".KfcgfK.", "..fcgf..", "..fcgf..", "..fcgf..", "..fcgf..", "..fcgf..", "..fcgf..", "..fcgf..", "..fcgf..", ".fhhggf.", ".fdchgf.", "..fcgf..", "..fcgf..", "..fcgf..", "..fcgf..", "..fcgf..", "..fKKf..", "..KhbK..", ".KchhbK.", ".KdchhK.", "..KddK..", "...KK..."]
    }
};
const T = 16, RAIL0 = 14, FAR_IN = 4, NEAR_IN = 1;   // the rail's lower line, in rows up from the floor (a look's own `rail` where its posts are taller)
/* All the pixels of one run: [X, Y, colour, which tile of the run]. at(fx, fy) gives the screen spot on the run's floor; lift(along) how far the floor there has climbed;
   postAt(along), optional, where a post meant for there should stand instead. */
function pixels(run, at, lift, postAt) {
    const { s, axis, line, a, b, dir } = run, look = LOOK[s] || LOOK.wood, C = look.c, out = new Map(), a0 = a * T, a1 = b * T, put = (x, y, c, t) => out.set(x + "," + y, [x, y, c, t]);
    const RAIL = look.rail || RAIL0, bar = look.bar;
    /* The floor's own spots are rounded to whole pixels, and rounding them again after adding a slope's climb makes the rail wobble. So: one spot, then the exact line from it. */
    /* How far in from the edge it stands (27 Nov 2026, his: it sat a bit over far edges, and could be closer to near ones). A post is a few
       pixels deep, so on an edge the camera looks across (the floor beyond, dir +1) it stands 4px in, wholly on the floor; on one nearer
       the camera (dir -1) 1px in, right along the edge. Both were 2px */
    const away = (dir > 0 ? FAR_IN : NEAR_IN) / T, start = axis === "x" ? at(a, line + dir * away) : at(line + dir * away, a), sx = axis === "x" ? 1 : -1;
    const spot = (A, up) => { const along = (A + .5) / T, d = along - a; return [Math.round(start[0] + sx * d * 16), Math.round(start[1] + d * 8 - lift(along) - (up || 0))]; };
    /* the side facing +y catches more light than the one facing +x */
    const side = axis === "x" ? ["m", "d"] : ["d", "e"];
    let lastY = null;
    for (let A = a0; A < a1; A++) {
        /* railUp: the bar half a row higher, as his bronze is drawn (16 Nov 2026) */
        const [X, Y] = spot(A, look.railUp && look.railUp[axis]), g = look.grain && (A * 7) % 23 < 3 ? 1 : 0, glint = look.grain ? (A * 5) % 37 < 2 : (((A % 16) + 16) % 16) < 8;
        /* on a steep climb, fill between this column and the last, so the rail never breaks */
        const from = lastY === null ? Y : Math.min(Y, lastY), to = lastY === null ? Y : Math.max(Y, lastY);
        const t = Math.floor(A / T);
        /* a flat bar (bronze, silver): the same four rows on both sides, no grain or glint */
        /* ...and it stops at the end post's shaft: along y its first column stood one past it, a nub he rubbed out */
        if (bar && axis === "y" && A === a0) { lastY = Y; continue; }
        if (bar) { for (let y = from; y <= to; y++) { put(X, y - RAIL, C[bar.K], t); put(X, y - RAIL - 1, C[bar.side], t); } put(X, Y - RAIL - 1, C[bar.side], t); put(X, Y - RAIL - 2, C[bar.lit], t); put(X, Y - RAIL - 3, C[bar.K], t); lastY = Y; continue; }
        for (let y = from; y <= to; y++) { put(X, y - RAIL, C.K, t); put(X, y - RAIL - 1, C[side[g]], t); }
        put(X, Y - RAIL - 1, C[side[g]], t); put(X, Y - RAIL - 2, glint && look.grain ? C.h : C.l, t); put(X, Y - RAIL - 3, C.K, t);
        lastY = Y;
    }
    const posts0 = new Set([a0 + 2, a1 - 2]);
    for (let A = Math.ceil((a0 + 8) / 32) * 32; A < a1 - 8; A += 32) posts0.add(A);
    /* postAt(along): where a post there should really stand (on small steps, a step's nose); kept inside the run and clear of the next post */
    const moved = [...posts0].map(c => { if (!postAt) return [c, c]; const m = Math.round(postAt((c + .5) / T) * T - .5); return [c, m >= a0 + 2 && m <= a1 - 2 ? m : c]; });
    const posts = moved.filter(([c, m], i) => m === c || !moved.some(([c2, m2], j) => j !== i && Math.abs(m2 - m) < 8 && (m2 === c2 || j < i))).map(q => q[1]);
    for (const c of posts) {
        const [X, Y] = spot(c);
        /* any width, centred as the 6-wide oak's is (half a pixel left of the spot) */
        /* flipX: drawn the other way round along x (his bronze run, 16 Nov 2026) */
        const flip = look.flipX && axis === "x";
        look.post.forEach((row, h) => { const half = row.length >> 1, n = row.length; for (let i = 0; i < n; i++) { const ch = row[flip ? n - 1 - i : i]; if (ch !== ".") put(X + i - half, Y - h, C[ch], Math.floor(c / T)); } });
    }
    return [...out.values()];
}
/* Touching tiles of one style, line and side join into runs. */
function runsOf(items) {
    const groups = new Map(), runs = [];
    for (const q of items) { const k = [q.s, q.axis, q.line, q.in].join("|"); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(q.t); }
    for (const [k, list] of groups) {
        const [s, axis, line, dir] = k.split("|"); list.sort((x, y) => x - y);
        let a = list[0], prev = list[0];
        for (let i = 1; i <= list.length; i++) { if (list[i] !== prev + 1) { runs.push({ s, axis, line: +line, dir: +dir, a, b: prev + 1 }); a = list[i]; } prev = list[i]; }
    }
    return runs;
}
if (typeof module !== "undefined") module.exports = { STYLES, pixels, runsOf };
if (typeof window !== "undefined") window.EdgeItems = { STYLES, pixels, runsOf };
})();

} };
MODULES["rope-barrier.js"] = { dir: "/site/tools/hallway-editor/render", run: function (module, exports, require, __dirname) {
/* The rope barrier: two poles, a hanging rope with a clasp at each end, and a wooden card in the middle (or not: p.noCard).
   A placed piece is { k: "rope", x, y, len, rot, noCard? }. It stands on a row of tiles and avatars can't cross them, like any furniture.
   Shared by the drawing (render/hw3.js) and the editor (placing ghost, cutting the Habbo), so the two can't disagree.
   Colours are the globe lamp's own (art/lamps/globe-lamp.png), its foot rounded; h is a step between its l and W, for the clasp. */
(function () {
"use strict";
const rgb = h => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
const paint = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, rgb(v)]));
const G = paint({ K: "000000", W: "eed09c", h: "c49660", l: "ab7a44", d: "6e4524", s: "54321a", L: "8c5c30", M: "ab7a44", N: "eed09c", O: "6e4524", P: "3a2110" });
/* The rope's colours (27 Nov 2026, his: "Colour options for rope too"): a set list, each one's four shades picked by hand rather than
   worked out, as the red's were. lit: the top's light; lit2: its twist; mid: the body; line: the dark side of a hanging end. */
const ROPES = {
    red: { name: "Red", c: paint({ lit: "a8322e", lit2: "8a1f22", mid: "641015", line: "220406" }) },
    navy: { name: "Navy", c: paint({ lit: "4a64a8", lit2: "34498a", mid: "1f2e5e", line: "0a0f22" }) },
    green: { name: "Bottle green", c: paint({ lit: "3e8a5e", lit2: "2c6b47", mid: "1a4a30", line: "081a10" }) },
    plum: { name: "Plum", c: paint({ lit: "8a3e82", lit2: "6b2c66", mid: "4a1c46", line: "1a0818" }) },
    gold: { name: "Gold", c: paint({ lit: "f0c878", lit2: "d4a24e", mid: "a8742c", line: "3a2410" }) },
    black: { name: "Black", c: paint({ lit: "5a5a62", lit2: "3e3e46", mid: "222228", line: "08080a" }) },
    cream: { name: "Cream", c: paint({ lit: "fff4dc", lit2: "e8d8b4", mid: "c8b48c", line: "4a3a22" }) }
};
const RED = ROPES.red.c;
const ropeOf = p => (ROPES[p.colour] || ROPES.red).c;
/* outline and strings black (16 Nov 2026, his drawing) */
const CARD = paint({ K: "000000", top: "b08248", face: "8e6030", ink: "2e1a0c", str: "000000" });
const SHAFT = ".....KsLsK.....", GLINT = ".....KsMsK.....", HOT = ".....KsNsK.....";
const POLE = [
    "......KKK......",
    ".....KNMLK.....",
    "....KNNMLOK....",
    "....KMMLLOK....",
    "....KLLLOPK....",
    ".....KLOPK.....",
    "....KNMLOPK....",
    ".....KKKKK.....",
    HOT, GLINT, GLINT, SHAFT, SHAFT, SHAFT, SHAFT, SHAFT, SHAFT, SHAFT, SHAFT, SHAFT, SHAFT, GLINT, HOT, GLINT, SHAFT, SHAFT,
    "...KKMsLsMKK...",
    /* the foot's highlights as he redrew them (16 Nov 2026) */
    ".KKNMMsLsMMLKK.",
    "KNNMMNsLsMMMLLK",
    "KNMMMMNMMMMMMLK",
    "KONNMMMMMMMMLPK",
    ".KOONNNMMMLPPK.",
    "..KKOOOOPPPKK..",
    "....KKKKKKK...."
];
const FOOT = POLE.length - 5;      // the stamp's row that stands on the floor: the middle of the disc's top
const ATTACH = FOOT - 6;           // rows up from the floor where the rope clips on: the ring under the ball
const IN = .36;                    // how far in from the run's ends the poles stand, in tiles
const END = 7;                     // columns from a pole's centre that its clasp takes
const CARD_W = 17, CARD_H = 10, CARD_DROP = 3;
const MIN_FOR_CARD = 3;
/* His clasps (16 Nov 2026, rope-barrier-card-along-x.png made over): the pixels his drawing has that the clasp() below doesn't, as
   [columns from the pole, rows from its foot, colour or null to rub out], the far pole's and the near one's, worked out on a 4-tile
   barrier along x and laid over the drawn clasp, so they follow it on other lengths. Along y they're mirrored, as the whole barrier is. */
const CLASP_FIX = { far: [[2,-25,"3a2110"],[1,-24,"3a2110"],[3,-24,"000000"],[1,-23,"6e4524"],[2,-23,"3a2110"],[3,-23,"c49660"],[4,-23,"c49660"],[2,-22,"c49660"],[3,-22,"6e4524"],[4,-22,"eed09c"],[6,-22,"000000"],[3,-21,"c49660"],[6,-21,"eed09c"],[7,-21,"000000"],[5,-20,"ab7a44"],[6,-20,"ab7a44"],[7,-20,"eed09c"],[8,-20,"000000"],[5,-19,"6e4524"],[5,-18,"6e4524"],[6,-18,"6e4524"],[7,-18,"000000"],[5,-17,"000000"],[6,-17,"000000"],[7,-17,"641015"],[8,-17,"a8322e"],[5,-16,null],[6,-16,"000000"],[7,-16,"641015"],[8,-16,"641015"],[5,-15,null],[6,-15,null]], near: [[-4,-26,"000000"],[-5,-26,"000000"],[-4,-25,"c49660"],[-5,-25,"eed09c"],[-3,-24,"000000"],[-4,-24,"ab7a44"],[-5,-24,"ab7a44"],[-6,-24,"000000"],[-7,-24,"8a1f22"],[-5,-23,"000000"],[-6,-23,"641015"],[-7,-23,"641015"],[-3,-22,"6e4524"],[-4,-22,"6e4524"],[-6,-22,"000000"],[-5,-21,null],[-6,-21,null],[-7,-21,null]] };            // on 2 tiles the clasps and the card leave no rope to see

/* Where the poles stand along the run, in tiles from its start. A barrier: two, IN from each end. A railing (k "roperail", 27 Nov 2026,
   his: "drawing it draws repeated rope barriers naturally connected with 1 pole between each piece of rope"): the same two end poles, and
   one shared pole between each length of rope, the lengths as near 2 tiles as the run allows (his pick). */
const RAIL_SPAN = 2, RAIL_END = 6;
function polesAlong(n, rail) {
    if (!rail) return [IN, n - IN];
    const run = n - 2 * IN, spans = Math.max(1, Math.round(run / RAIL_SPAN)), out = [];
    for (let i = 0; i <= spans; i++) out.push(IN + run * i / spans);
    return out;
}
/* How it stands (27 Nov 2026, his: "an option to have it open permanently", both ways): p.open "hanging", unhooked and hanging from its
   near pole, or "poles", the rope taken away. Either way avatars walk between the poles. */
const OPEN = { hanging: "Open: unhooked, hanging", poles: "Open: poles only" };

/* at(fx, fy) gives the screen spot on the floor there. Returns { list: [X, Y, colour, tile of the run], feet: [[X, Y, tile]] }, far pole first, in painting order.
   p.part draws only some of it: "poles", "rope" (the strung rope, clasps and card), "hanging" (the unhooked rope alone). */
function pixels(p, at) {
    const n = Math.max(2, p.len || 3), along = !!p.rot, spot = d => along ? at(p.x + .5, p.y + d) : at(p.x + d, p.y + .5), rail = p.k === "roperail" || !!p.rail;
    const ROPE = ropeOf(p), recol = { [RED.lit.join()]: ROPE.lit, [RED.lit2.join()]: ROPE.lit2, [RED.mid.join()]: ROPE.mid };
    const ds = polesAlong(n, rail), F = ds.map(spot), T = ds.map(d => Math.max(0, Math.min(n - 1, Math.floor(d)))), last = F.length - 1;
    const list = [], put = (x, y, c, t) => list.push([x, y, c, t]);
    const part = p.part || (p.open === "poles" ? "poles" : p.open === "hanging" && !rail ? "open" : null);
    const poles = part !== "rope" && part !== "hanging", cords = !part || part === "rope", hang = part === "hanging" || part === "open";
    const pole = (f, t) => { if (poles) POLE.forEach((row, r) => { for (let i = 0; i < 15; i++) if (row[i] !== ".") put(f[0] + i - 7, f[1] + r - FOOT, G[row[i]], t); }); };
    const fix = new Map();
    /* the railing (27 Nov 2026, his: stray pixels and oddities at its rope and clasps): his clasp touch-ups (CLASP_FIX) were worked out on a
       barrier's long, shallow swag, and on the railing's short, steeper lengths they landed beside the rope; it draws the clasps alone, and
       a little shorter, so each length keeps more rope than metal */
    const endW = rail ? RAIL_END : END;
    pole(F[0], T[0]);
    for (let s = 0; s < last; s++) {
        const a = F[s], b = F[s + 1], tA = T[s], tB = T[s + 1], dA = ds[s], span = (n - 2 * IN) / last;
        const dir = b[0] > a[0] ? 1 : -1, wide = Math.abs(b[0] - a[0]), sag = Math.min(11, 3 + (span + 2 * IN) * 1.3);
        const yAt = X => { const t = Math.abs(X - a[0]) / wide; return a[1] + (b[1] - a[1]) * t - ATTACH + sag * 4 * t * (1 - t); };
        /* unclipped: it hangs from the near pole */
        if (hang && s === last - 1) for (let k = 0; k < 16; k++) { put(b[0] + 3, b[1] - ATTACH + k, k < 2 ? G.l : k % 4 < 2 ? ROPE.lit : ROPE.mid, tB); put(b[0] + 4, b[1] - ATTACH + k, ROPE.line, tB); }
        let prev = null;
        if (cords) for (let k = endW; k <= wide - endW; k++) {
            const X = a[0] + dir * k, y = Math.round(yAt(X)), from = prev === null ? y : Math.min(y, prev), to = prev === null ? y : Math.max(y, prev);
            const t = Math.max(0, Math.min(n - 1, Math.floor(dA + (k / wide) * span)));
            /* outlined in black above and below (16 Nov 2026, his drawing) */
            put(X, from - 2, G.K, t);
            put(X, from - 1, ((k + Math.floor(k / 2)) % 4) < 2 ? ROPE.lit : ROPE.lit2, t);
            for (let q = from; q <= to; q++) put(X, q, ROPE.mid, t);
            put(X, to + 1, G.K, t);
            prev = y;
        }
        /* A clasp: a ring on the pole, a thin hook, and a short sleeve the rope goes into. The far pole's is painted over its shaft; the near pole is painted after its own, so that hook goes round the back. */
        const clasp = (from, sign, t) => {
            const R = [from[0] + sign * 3, from[1] - ATTACH], Qx = from[0] + sign * endW, Q = [Qx, Math.round(yAt(Qx))];
            const L = Math.hypot(Q[0] - R[0], Q[1] - R[1]) || 1, ux = (Q[0] - R[0]) / L, uy = (Q[1] - R[1]) / L;
            /* flat: cut square at the rope end instead of rounded, so the sleeve stops where the rope starts */
            const seg = (s0, s1, r, shade, flat) => {
                const x0 = Math.floor(R[0] + ux * s0), x1 = Math.floor(R[0] + ux * s1), y0 = Math.floor(R[1] + uy * s0), y1 = Math.floor(R[1] + uy * s1);
                for (let y = Math.min(y0, y1) - 4; y <= Math.max(y0, y1) + 4; y++) for (let x = Math.min(x0, x1) - 4; x <= Math.max(x0, x1) + 4; x++) {
                    const dx = x - R[0], dy = y - R[1], raw = dx * ux + dy * uy, s = Math.max(s0, Math.min(s1, raw)), nx = dx - ux * s, ny = dy - uy * s, d = Math.hypot(nx, ny);
                    if (flat && raw > s1 + .5) continue;
                    if (d <= r + .5) put(x, y, flat && raw > s1 - .4 ? G.K : shade(d, ny, r), t);
                }
            };
            /* the sleeve: 3px of metal round the rope's end (his: 4.5 then 3 read too long), rounded at the hook, cut square where the rope goes in */
            const sleeveAt = Math.max(0, L - 3);
            seg(0, sleeveAt, 1.2, (d, ny) => d > .85 ? G.K : ny < 0 ? G.h : G.l);
            seg(sleeveAt, L, 2, (d, ny, r) => d > r - .5 ? G.K : ny < -.4 ? G.W : ny < .4 ? G.l : G.d, true);
            for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) { const d = Math.hypot(x, y); if (d <= 2.4) put(R[0] + x, R[1] + y, d > 1.4 ? G.K : y < 0 ? G.W : G.l, t); }
            for (let s = 0; s <= L - 2; s += .4) put(Math.round(R[0] + ux * s), Math.round(R[1] + uy * s), s > 1 && s < L - 3 ? G.h : G.l, t);
        };
        if (cords) { clasp(a, dir, tA); clasp(b, -dir, tB); }
        if (cords && !rail && !p.noCard && n >= MIN_FOR_CARD) {
            /* it hangs flat in the rope's plane, so it slants with it. Two plain ruled lines: two rows apart they'd lock into a checker on the slant. */
            const t = Math.floor(n / 2), slope = (b[1] - a[1]) / (b[0] - a[0]), midX = Math.round((a[0] + b[0]) / 2), left = midX - Math.floor(CARD_W / 2), cy = Math.round(yAt(midX)) + 1;
            const yOf = u => cy + Math.round((u - Math.floor(CARD_W / 2)) * slope);
            for (const u of [3, CARD_W - 4]) { const from = Math.round(yAt(left + u)) + 2, to = yOf(u) + CARD_DROP; for (let y = from; y < to; y++) put(left + u, y, CARD.str, t); }
            for (let u = 0; u < CARD_W; u++) for (let r = 0; r < CARD_H; r++) {
                const sideEdge = u === 0 || u === CARD_W - 1, endEdge = r === 0 || r === CARD_H - 1;
                if (sideEdge && endEdge) continue;
                put(left + u, yOf(u) + CARD_DROP + r, sideEdge || endEdge ? CARD.K : r === 1 ? CARD.top : CARD.face, t);
            }
            for (const r of [3, 6]) for (let u = 2; u <= 14; u++) put(left + u, yOf(u) + CARD_DROP + r, CARD.ink, t);
        }
        pole(b, tB);
        /* his clasp touch-ups, at both ends of every length of rope; the rope's own pixels in them in the chosen colour */
        if (cords && !rail) for (const [Fp, set, t] of [[a, CLASP_FIX.far, tA], [b, CLASP_FIX.near, tB]]) for (const [dx, dy, c] of set) {
            const col = c === null ? null : rgb(c);
            fix.set((Fp[0] + (along ? -dx : dx)) + "," + (Fp[1] + dy), col === null ? null : [recol[col.join()] || col, t]);
        }
    }
    if (fix.size) {
        for (let i = list.length - 1; i >= 0; i--) if (fix.has(list[i][0] + "," + list[i][1])) list.splice(i, 1);
        for (const [k, v] of fix) if (v) { const [x, y] = k.split(",").map(Number); list.push([x, y, v[0], v[1]]); }
    }
    return { list, feet: F.map((f, i) => [f[0], f[1], T[i]]) };
}
/* which tiles of the run a pole stands on: an open barrier stops nobody between them */
function poleTiles(p) { const n = Math.max(2, p.len || 3); return [...new Set(polesAlong(n, p.k === "roperail" || !!p.rail).map(d => Math.max(0, Math.min(n - 1, Math.floor(d)))))]; }
const ROPE_COLOURS = Object.fromEntries(Object.entries(ROPES).map(([k, v]) => [k, v.name]));
const api = { pixels, MIN_FOR_CARD, poleTiles, OPEN, ROPE_COLOURS };
if (typeof module !== "undefined" && module.exports) module.exports = api;
if (typeof window !== "undefined") window.RopeBarrier = api;
})();

} };
MODULES["archway.js"] = { dir: "/site/tools/hallway-editor/render", run: function (module, exports, require, __dirname) {
/* The freestanding archway (27 Nov 2026, rebuilt from the mock-up he signed off: "Archway looks really good! It shouldn't have the exit
   sign/text on it though"). The first one was the entrance's arch cut out of its wall and stretched: its posts' feet were cut flat, a long
   beam was one column of wood repeated, and an end dropped its post wherever the floor stopped, so the beam could float.

   It's built as a real object in the room's 2:1 space, in the entrance arch's own woods: a square post at each end on a plinth, the dark
   dado with a light rail, panelled wood above, the lintel's inner corners rounded into the posts (the entrance's spandrels), a row of
   recessed panels along the lintel, and a cornice a step proud all round. Where a run's start meets a wall that's really drawn there,
   that end is a pilaster set against the wall instead of a post. Only the start can: walls are only ever on a floor's back edges.

   ARCHWAYS JOIN (27 Nov 2026, his: drawn with a pillar beside another archway's, "they naturally join together forming a larger 2 tile
   pillar"; on the same tile, "a seamless archway (the pillar stays, but becomes part of a bigger longer archway)"; at corners too; from
   either end; and each stays its own piece). So the archways that touch are built together, as one object in one depth-sorted picture:
   a pillar two of them share is one post, two side by side are one wide pillar, and nothing draws an outline through a join.

   AND IT SORTS BY TILE (27 Nov 2026, his: "the archway overlaps furniture in front of it"). It was one sprite at one depth, so anything
   standing in front of its first tiles was painted over. Every pixel now knows the floor tile it stands over, and each tile's pixels are a
   sprite of their own, sorted with that tile, as the rope barrier's are.

   group(members) -> picture: members [{ x, y, n, alongY, wall }] in tiles (wall: a wall is really drawn beyond its start). Returns
   { w, h, rgba, tile (per pixel: index into tiles, -1 for none), tiles: [[tx, ty, member]], ox, oy }, (ox, oy) being where tile (0, 0)'s
   top corner on the floor falls in the picture. joins(members) says which ends meet which, for the editor too. */
(function () {
"use strict";
const hex = h => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
const C = {
    // the light panelled wood (the entrance arch's surround), dark to light
    w1: hex("61361f"), w2: hex("754a2c"), w3: hex("895e39"), w4: hex("9d7146"), w5: hex("b1804a"), w6: hex("c79556"),
    // the dark dado
    d0: hex("450e00"), d1: hex("5a1a06"), d2: hex("712f16"), d3: hex("925030"), d4: hex("af6947"), d5: hex("7d4122")
};
const shade = (c, k) => [Math.max(0, Math.min(255, Math.round(c[0] * k))), Math.max(0, Math.min(255, Math.round(c[1] * k))), Math.max(0, Math.min(255, Math.round(c[2] * k)))];

/* sizes in room px (a tile is 16): posts 8 square in the middle of their tile, as the Pillar furniture is (27 Nov 2026, his pick of the
   mock-ups: they were 11); the opening 82 high; the lintel 20 deep, as deep as the posts; the cornice 4; the base as the Pillar's */
/* (27 Nov 2026, his: "still too big") 7.5 wide with the plinth one step proud draws 18px across the shaft and 22 across the base, the
   Pillar furniture's own; 8 and a step and a half were 19 and 25 */
const S = { p0: 4.25, p1: 11.75, open: 82, beam: 20, cornice: 4, plinth: 6, foot: 1, dado: 34, collar: 3, R: 9, pil: 5 };
const HEIGHT = S.open + S.beam + S.cornice;

/* ---- which ends meet: the same tile (they share the post) or the tile beside it, any way round (one wide pillar) ---- */
const endTiles = m => [[m.x, m.y], m.alongY ? [m.x, m.y + m.n - 1] : [m.x + m.n - 1, m.y]];
function joins(ms) {
    const out = ms.map(() => [null, null]);
    ms.forEach((m, i) => endTiles(m).forEach((t, e) => {
        ms.forEach((o, j) => { if (j === i) return; endTiles(o).forEach((u, f) => {
            const d = Math.abs(t[0] - u[0]) + Math.abs(t[1] - u[1]);
            if (d > 1) return;
            const kind = d === 0 ? "shared" : "merged", was = out[i][e];
            if (!was || (was.kind === "merged" && kind === "shared")) out[i][e] = { kind, with: j, end: f, tile: u };
        }); });
    }));
    return out;
}
/* ---- where two cross in the middle, a + (28 Nov 2026 fixes, item 8, his pick "shared post at the crossing"): their lintels ran straight
   through each other with nothing under them. One post now stands on the crossing tile, the same pillar as a join's, and each lintel
   meets it as it meets its end posts. Only a tile in the middle of both runs: where an end is, its own post or join already stands.
   crossings(ms) -> per archway, [{ k (tiles along its run), tile, with }] ---- */
function crossings(ms) {
    const out = ms.map(() => []);
    ms.forEach((a, i) => ms.forEach((b, j) => {
        if (j <= i || !!a.alongY === !!b.alongY) return;
        const t = a.alongY ? [a.x, b.y] : [b.x, a.y], ka = a.alongY ? t[1] - a.y : t[0] - a.x, kb = b.alongY ? t[1] - b.y : t[0] - b.x;
        if (ka <= 0 || ka >= a.n - 1 || kb <= 0 || kb >= b.n - 1) return;
        out[i].push({ k: ka, tile: t, with: j }); out[j].push({ k: kb, tile: t, with: i });
    }));
    return out;
}
/* the archways that touch, as groups (indices into ms) */
function groups(ms) {
    const J = joins(ms), X = crossings(ms), seen = new Set(), out = [];
    ms.forEach((m, i) => { if (seen.has(i)) return; const g = [], stack = [i]; seen.add(i);
        while (stack.length) { const k = stack.pop(); g.push(k); for (const e of [...J[k], ...X[k]]) if (e && !seen.has(e.with)) { seen.add(e.with); stack.push(e.with); } }
        out.push(g.sort((a, b) => a - b)); });
    return out;
}

const memo = new Map();
function group(ms) {
    const key = JSON.stringify(ms.map(m => [m.x, m.y, m.n, m.alongY ? 1 : 0, m.wall ? 1 : 0])); if (memo.has(key)) return memo.get(key);
    const J = joins(ms);
    let gx = Infinity, gy = Infinity, gx1 = -Infinity, gy1 = -Infinity;
    for (const m of ms) for (const t of endTiles(m)) { gx = Math.min(gx, t[0]); gy = Math.min(gy, t[1]); gx1 = Math.max(gx1, t[0]); gy1 = Math.max(gy1, t[1]); }
    /* world: room px from tile (gx, gy)'s top corner; X along x, Y along y, Z up */
    const WX = (gx1 - gx + 1) * 16, WY = (gy1 - gy + 1) * 16, H = HEIGHT, M = 6;
    const W = WX + WY + 2 * M, Hh = H + (WX + WY) / 2 + 2 * M;
    const ox = M + WY, oy = M + H;
    const rgba = new Uint8ClampedArray(W * Hh * 4), zb = new Float32Array(W * Hh).fill(-1e9), face = new Int8Array(W * Hh).fill(-1), own = new Int32Array(W * Hh).fill(-1);
    /* the tiles pixels can belong to: every tile of every run, the first archway to stand on one owning it */
    const tiles = [], tileIx = new Map();
    ms.forEach((m, i) => { for (let k = 0; k < m.n; k++) { const t = m.alongY ? [m.x, m.y + k] : [m.x + k, m.y], q = t[0] + "," + t[1]; if (!tileIx.has(q)) { tileIx.set(q, tiles.length); tiles.push([t[0], t[1], i]); } } });
    /* a point's tile: the one under it, or, for a step proud over a run's end, the nearest of the run that drew it */
    const tileOf = (mi, X, Y) => {
        const tx = gx + Math.floor(X / 16), ty = gy + Math.floor(Y / 16), q = tileIx.get(tx + "," + ty); if (q !== undefined) return q;
        const m = ms[mi], k = Math.max(0, Math.min(m.n - 1, m.alongY ? ty - m.y : tx - m.x)); return tileIx.get(m.alongY ? m.x + "," + (m.y + k) : (m.x + k) + "," + m.y);
    };
    /* where two faces meet, both claim the edge's pixels at one depth: a fixed order settles it, so an edge is a clean line */
    const TIE = [.005, .003, .004];          // faces: 0 +Y (lit), 1 +X (in shade), 2 top
    const LIGHT = [1, .78, 1.18];
    let owner = 0;
    const put = (X, Y, Z, c, f) => {
        const sx = Math.floor(ox + X - Y), sy = Math.floor(oy + (X + Y) / 2 - Z), d = X + Y + Z * .001 + TIE[f];
        if (sx < 0 || sy < 0 || sx >= W || sy >= Hh) return; const i = sy * W + sx; if (d < zb[i]) return; zb[i] = d; face[i] = f; own[i] = tileOf(owner, X, Y);
        rgba[i * 4] = c[0]; rgba[i * 4 + 1] = c[1]; rgba[i * 4 + 2] = c[2]; rgba[i * 4 + 3] = 255;
    };
    /* A box in world px. Only the faces the camera can see: +Y, +X and the top. tex(f, a, b, B, box) gives the colour: a runs along the
       face (world X on +Y faces, world Y on +X faces, so grooves line up across boxes and joins), b up it, B its height. carve(along, Z)
       hollows the rounded corners; along is X or Y, whichever the run goes. */
    const box = (X0, X1, Y0, Y1, Z0, Z1, tex, carve, alongY) => {
        const st = .5, inside = carve ? (X, Y, Z) => carve(alongY ? Y : X, Z) : () => true, bx = { X0, X1, Y0, Y1, Z0, Z1 };
        for (let X = X0; X <= X1; X += st) for (let Z = Z0; Z <= Z1; Z += st) if (inside(X, Y1, Z)) put(X, Y1, Z, tex(0, X, Z - Z0, Z1 - Z0, bx), 0);
        for (let Y = Y0; Y <= Y1; Y += st) for (let Z = Z0; Z <= Z1; Z += st) if (inside(X1, Y, Z)) put(X1, Y, Z, tex(1, Y, Z - Z0, Z1 - Z0, bx), 1);
        for (let X = X0; X <= X1; X += st) for (let Y = Y0; Y <= Y1; Y += st) if (inside(X, Y, Z1)) put(X, Y, Z1, tex(2, alongY ? Y : X, 0, 0, bx), 2);
        /* a carved box's curved underside, seen through the opening; numbered as the run's front face, or the outline pass draws a checker down the curve */
        if (carve) { const fr = alongY ? 1 : 0;
            for (let a = alongY ? Y0 : X0; a <= (alongY ? Y1 : X1); a += st) { let Z = Z0; while (Z <= Z1 && !carve(a, Z)) Z += st; if (Z > Z0 && Z <= Z1) for (let c = alongY ? X0 : Y0; c < (alongY ? X1 : Y1); c += st) put(alongY ? c : a, alongY ? a : c, Z, shade(C.w2, .8), fr); } }
    };
    // panelled light wood: grooves every 4px, a frame at the box's own edges
    const panel = (f, a, b, B, bx) => { const k = LIGHT[f]; if (f === 2) return shade((Math.floor(a) % 6 < 3) ? C.w5 : C.w4, 1.05);
        const lo = f === 0 ? bx.X0 : bx.Y0, hi = f === 0 ? bx.X1 : bx.Y1;
        if (a - lo < 1.5 || hi - a < 1.5) return shade(C.w2, k); if (b > B - 1.5) return shade(C.w5, k); if (b < 1) return shade(C.w1, k);
        const g = ((Math.floor(a) % 4) + 4) % 4; return shade(g === 0 ? C.w2 : g === 1 ? C.w5 : C.w4, k); };
    /* THE BASE AS THE PILLAR FURNITURE'S (27 Nov 2026, his: "give the archway's pillars the same bottom design as the furniture pillar"):
       a plinth of plain very dark wood a step and a half wider all round; the lower shaft dark red-brown, the lit face with a groove every
       4px, the shaded face darker with lighter grooves; and a collar where the light wood starts, a step and a half proud, light along
       its top edge and dark below, as the Pillar's moulded ring */
    const dado = (f, a, b, B, bx) => { if (f === 2) return C.d2; const lo = f === 0 ? bx.X0 : bx.Y0, gr = ((Math.floor(a - lo) % 4) + 4) % 4 === 3;
        return f === 0 ? (gr ? C.d1 : C.d2) : (gr ? C.d2 : C.d1); };
    const plinth = () => C.d0;
    const cornice = (f, a, b, B) => { if (f === 2) return C.w6; const k = LIGHT[f]; return shade(b > B - 1.5 ? C.w6 : b < 1 ? C.w1 : C.w3, k); };
    const collar = (f, a, b, B) => { if (f === 2) return C.w6; const c = b > B - 1 ? C.d5 : C.d0; return f === 1 ? shade(c, .85) : c; };

    /* ---- the pillars: every end's post square, merged where two stand side by side; a pilaster where an unjoined start meets a wall ---- */
    const T = (tx, ty) => [(tx - gx) * 16, (ty - gy) * 16];
    const pillars = [];                  // { X0, X1, Y0, Y1, member, wall }
    const endInfo = ms.map(() => [null, null]);
    ms.forEach((m, i) => endTiles(m).forEach((t, e) => {
        const j = J[i][e], o = T(t[0], t[1]);
        if (e === 0 && !j && m.wall) {        // a pilaster against the wall behind the start
            const p = m.alongY ? { X0: o[0] + S.p0, X1: o[0] + S.p1, Y0: o[1], Y1: o[1] + S.pil } : { X0: o[0], X1: o[0] + S.pil, Y0: o[1] + S.p0, Y1: o[1] + S.p1 };
            p.member = i; p.wall = true; pillars.push(p); endInfo[i][e] = p; return;
        }
        const sq = { X0: o[0] + S.p0, X1: o[0] + S.p1, Y0: o[1] + S.p0, Y1: o[1] + S.p1, member: i };
        const same = pillars.find(p => !p.wall && p.X0 <= sq.X0 && p.X1 >= sq.X1 && p.Y0 <= sq.Y0 && p.Y1 >= sq.Y1);
        if (same) { endInfo[i][e] = same; return; }
        /* beside another's post: one pillar across both tiles */
        const GAP = 16 - (S.p1 - S.p0), near = j && j.kind === "merged" && pillars.find(p => !p.wall && ((p.Y0 === sq.Y0 && p.Y1 === sq.Y1 && (Math.abs(p.X1 - sq.X0) === GAP || Math.abs(sq.X1 - p.X0) === GAP)) || (p.X0 === sq.X0 && p.X1 === sq.X1 && (Math.abs(p.Y1 - sq.Y0) === GAP || Math.abs(sq.Y1 - p.Y0) === GAP))));
        if (near) { near.X0 = Math.min(near.X0, sq.X0); near.X1 = Math.max(near.X1, sq.X1); near.Y0 = Math.min(near.Y0, sq.Y0); near.Y1 = Math.max(near.Y1, sq.Y1); endInfo[i][e] = near; return; }
        pillars.push(sq); endInfo[i][e] = sq;
    }));
    /* a post where two cross, shared by both */
    const XS = crossings(ms), crossAt = new Map();
    XS.forEach((list, i) => list.forEach(c => { const q = c.tile[0] + "," + c.tile[1]; if (crossAt.has(q)) return;
        const o = T(c.tile[0], c.tile[1]), sq = { X0: o[0] + S.p0, X1: o[0] + S.p1, Y0: o[1] + S.p0, Y1: o[1] + S.p1, member: i };
        crossAt.set(q, pillars.find(p => !p.wall && p.X0 <= sq.X0 && p.X1 >= sq.X1 && p.Y0 <= sq.Y0 && p.Y1 >= sq.Y1) || (pillars.push(sq), sq)); }));
    for (const p of pillars) {
        owner = p.member; const e = p.wall ? 0 : 1, wx = p.wall && !ms[p.member].alongY, wy = p.wall && ms[p.member].alongY;
        const k = S.foot;
        box(p.X0 - (wx ? 0 : k * e), p.X1 + k, p.Y0 - (wy ? 0 : k * e), p.Y1 + k, 0, S.plinth, plinth);          // its plinth, a step proud
        box(p.X0, p.X1, p.Y0, p.Y1, S.plinth, S.dado, dado);                                                    // the dark lower shaft
        box(p.X0 - (wx ? 0 : e), p.X1 + 1, p.Y0 - (wy ? 0 : e), p.Y1 + 1, S.dado, S.dado + S.collar, collar);   // the collar, a step proud
        box(p.X0, p.X1, p.Y0, p.Y1, S.dado + S.collar, S.open, panel);                                         // panelled wood up to the lintel
    }
    /* ---- each archway's lintel, its rounded inner corners and its cornice ---- */
    ms.forEach((m, i) => {
        owner = i;
        const A = endInfo[i][0], B = endInfo[i][1], ay = m.alongY, t0 = T(m.x, m.y);
        let c0 = ay ? t0[0] + S.p0 : t0[1] + S.p0, c1 = ay ? t0[0] + S.p1 : t0[1] + S.p1;
        /* two side by side the same way, both ends joined: their pillars are one deep pillar, so their lintels meet across the gap too, one deep lintel */
        const pj = J[i][0] && J[i][1] && J[i][0].with === J[i][1].with && J[i][0].kind === "merged" && J[i][1].kind === "merged" ? ms[J[i][0].with] : null;
        if (pj && pj.alongY === ay && (ay ? pj.y === m.y && Math.abs(pj.x - m.x) === 1 : pj.x === m.x && Math.abs(pj.y - m.y) === 1)) {
            const across = ay ? pj.x - m.x : pj.y - m.y, edge = ay ? t0[0] : t0[1];
            if (across > 0) c1 = edge + 16; else c0 = edge;
        }
        const lo = p => ay ? p.Y0 : p.X0, hi = p => ay ? p.Y1 : p.X1;
        /* its span: over both pillars; where the next archway carries straight on from a pillar beside this one, on to the tile's edge so the lintels meet */
        let s0 = lo(A), s1 = hi(B);
        const straight = (e) => { const j = J[i][e]; return j && j.kind === "merged" && ms[j.with].alongY === ay; };
        if (straight(0)) s0 = Math.min(s0, ay ? t0[1] : t0[0]);
        if (straight(1)) { const tb = endTiles(m)[1], ob = T(tb[0], tb[1]); s1 = Math.max(s1, (ay ? ob[1] : ob[0]) + 16); }
        const bx = (a0, a1, z0, z1, tex, carve, e) => ay ? box(c0 - (e || 0), c1 + (e || 0), a0, a1, z0, z1, tex, carve, true) : box(a0, a1, c0 - (e || 0), c1 + (e || 0), z0, z1, tex, carve, false);
        /* its openings: between its end posts, split by any post where another crosses it (item 8), each with its own rounded corners and panels */
        const mids = XS[i].map(c => crossAt.get(c.tile[0] + "," + c.tile[1])).sort((p, q) => lo(p) - lo(q)), ups = [A, ...mids, B];
        const opens = []; for (let k = 0; k + 1 < ups.length; k++) { const in0 = hi(ups[k]), in1 = lo(ups[k + 1]), span = Math.max(1, in1 - in0), bays = Math.max(1, Math.round((span - 4) / 24));
            opens.push({ in0, in1, R: Math.min(S.R, Math.max(2, (in1 - in0) / 2 - 1)), span, bayW: (span - 4) / bays }); }
        for (const { in0, in1, R } of opens) if (in1 - in0 > 2) {
            const corner = (u, Z) => { const l = u - in0, r = in1 - u; if (l < R) return Math.hypot(R - l, S.open - R - Z) >= R || Z >= S.open - .01; if (r < R) return Math.hypot(R - r, S.open - R - Z) >= R || Z >= S.open - .01; return false; };
            const cTex = (f, a, b, B2, b2) => panel(f, a, b + 40, 99, { X0: -1e9, X1: 1e9, Y0: -1e9, Y1: 1e9 });
            bx(in0, in0 + R, S.open - R, S.open, cTex, corner); bx(in1 - R, in1, S.open - R, S.open, cTex, corner);
        }
        /* the lintel: a frame, and a row of recessed panels evenly along its opening (no sign: his) */
        const top = S.open + S.beam;
        const lintel = (f, a, b, B2, b2) => {
            const front = ay ? f === 1 : f === 0;
            if (!front) return panel(f, a, b, B2, b2);
            const k = LIGHT[f];
            if (b > B2 - 2) return shade(C.w5, k);                                        // the top moulding
            if (b < 1.5) return shade(C.w2, k);                                          // its underside edge
            const o = opens.length === 1 ? opens[0] : opens.find(p => a >= p.in0 && a <= p.in1) || { in0: 0, span: -1e9, bayW: 1 }, { in0, span, bayW } = o;
            const u = a - in0 - 2, q = u - Math.floor(u / bayW) * bayW, inBay = u > 0 && u < span - 4 && b > 4 && b < B2 - 4;
            if (inBay && q > 2 && q < bayW - 2) return q < 3.5 || b > B2 - 5 ? shade(C.w2, k) : b < 5 ? shade(C.w5, k) : shade(C.w3, k);
            const g = ((Math.floor(a) % 4) + 4) % 4; return shade(g === 0 ? C.w3 : C.w4, k);
        };
        bx(s0, s1, S.open, top, lintel);
        const wallStart = A.wall ? 0 : 1, joinedEnd = e => !!J[i][e];
        bx(s0 - (joinedEnd(0) ? 0 : wallStart), s1 + (joinedEnd(1) ? 0 : 1), top, H, cornice, null, 1);     // the cornice, a step proud
    });
    /* ---- the outline: black round the shape, a darker line only where two faces truly meet (a different side, or a step in depth) ---- */
    const out = new Uint8ClampedArray(rgba), tile = new Int32Array(own), solid = (x, y) => x >= 0 && y >= 0 && x < W && y < Hh && rgba[(y * W + x) * 4 + 3];
    for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (!rgba[i * 4 + 3]) {
            /* an outline pixel goes with the tile of what it outlines: the nearest of the pixels beside it */
            const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([dx, dy]) => solid(x + dx, y + dy));
            if (n) { out[i * 4 + 3] = 255; tile[i] = own[(y + n[1]) * W + x + n[0]]; }
            continue;
        }
        let edge = false;
        for (const j of [x + 1 < W ? i + 1 : -1, y + 1 < Hh ? i + W : -1]) { if (j < 0 || !rgba[j * 4 + 3]) continue;
            if (face[j] !== face[i] || Math.abs(zb[j] - zb[i]) > 1.6) edge = true; }
        if (edge) for (let k = 0; k < 3; k++) out[i * 4 + k] = Math.round(rgba[i * 4 + k] * .55);
    }
    /* cropped to what's drawn */
    let x0 = W, y0 = Hh, x1 = -1, y1 = -1;
    for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) if (out[(y * W + x) * 4 + 3]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const w = x1 - x0 + 1, h = y1 - y0 + 1, crop = new Uint8ClampedArray(w * h * 4), ct = new Int32Array(w * h);
    for (let y = 0; y < h; y++) { crop.set(out.subarray(((y + y0) * W + x0) * 4, ((y + y0) * W + x0 + w) * 4), y * w * 4); ct.set(tile.subarray((y + y0) * W + x0, (y + y0) * W + x0 + w), y * w); }
    /* where tile (0, 0)'s top corner falls: the group's origin is tile (gx, gy) */
    const res = { w, h, rgba: crop, tile: ct, tiles, ox: ox - x0 - (gx - gy) * 16, oy: oy - y0 - (gx + gy) * 8, byTile: tiles.map(() => []) };
    /* each tile's pixels, [x, y, r, g, b], for drawing it as its own sprite */
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const q = y * w + x; if (crop[q * 4 + 3] && ct[q] >= 0) res.byTile[ct[q]].push([x, y, crop[q * 4], crop[q * 4 + 1], crop[q * 4 + 2]]); }
    memo.set(key, res); if (memo.size > 300) memo.delete(memo.keys().next().value);
    return res;
}
/* ---- WHAT AN ARCHWAY STANDS ON: one rule for the editor's ghost and the map picture (28 Nov 2026 fixes, items 6 and 7) ----
   The editor's ghost and render/hw3.js each had their own test for "a wall behind the start", and they differed (the editor knew No wall
   edges but not stairwells; the picture knew stairwells but drew a pilaster against a No wall edge), so the ghost could show a pilaster
   where the picture drew a post. Each now tells these what it knows of the floor, from its own data (the editor's cells, the picture's
   patches), as q:
     floor(x, y)   this storey's floor is there (not a stairwell's hole in it)
     slot(x, y)    a stairwell's slot cut back into this storey (the stairs up from it)
     hole(x, y)    a stairwell's hole in this storey's floor (the stairs from below come up through it)
     stands(axis, x, y)  a wall can stand on the open edge behind tile (x, y): it doesn't look out over the floor below, or a door or his
                   Show wall holds it up
     none(axis, line, t)  his No wall on that edge, or a portal's opening (the entrance, a theatre, a tunnel)
   standing(m, q): how many of its tiles, from the start, stand on floor. A run that went off the floor drew its far post and lintel out
   in the air (28 Nov scan, renderer 1), so it's drawn only that far, its far post on the last floor tile; its stored length stays. */
function standing(m, q) {
    let k = 0; while (k < m.n && q.floor(m.alongY ? m.x : m.x + k, m.alongY ? m.y + k : m.y)) k++;
    return Math.max(1, k);
}
function wallBehind(m, q) {
    const ay = !!m.alongY, bx = ay ? m.x : m.x - 1, by = ay ? m.y - 1 : m.y, axis = ay ? "x" : "y", line = ay ? m.y : m.x, t = ay ? m.x : m.y;
    const onSlot = !!q.slot(m.x, m.y);
    if (!onSlot && !q.floor(m.x, m.y)) return false;                       // not on this storey's floor at all
    if (q.floor(bx, by) || q.slot(bx, by) || q.hole(bx, by)) return false; // the floor, or a stairwell, carries on behind it
    if (q.none(axis, line, t)) return false;
    return onSlot || !!q.stands(axis, m.x, m.y);                          // a stairwell's slot is walled all round
}
/* a portal's opening (the entrance, a theatre, a tunnel: 8 tiles of wall each), as render/hw3.js fromMap takes them */
function portalAt(map, id, axis, line, t) {
    const ok = q => !!q && (q.axis === "x" || q.axis === "y") && Number.isFinite(q.line) && Number.isFinite(q.at);
    const list = [map && map.entrance, ...(map && Array.isArray(map.theatres) ? map.theatres.filter(ok) : []), ...(map && Array.isArray(map.tunnels) ? map.tunnels.filter(ok) : [])];
    return list.some(q => !!q && q.level === id && q.axis === axis && q.line === line && t >= q.at && t < q.at + 8);
}
/* where along its run, in tiles, each of an archway's uprights stands (avoiding them is the editor's walking): a joined end's pillar
   may run to the tile's edge */
function posts(n, wallA, joinedA, joinedB) {
    return { a: wallA ? [0, S.pil / 16] : joinedA ? [0, 1] : [S.p0 / 16, S.p1 / 16], b: joinedB ? [n - 1, n] : [n - 1 + S.p0 / 16, n - 1 + S.p1 / 16] };
}
const api = { group, groups, joins, crossings, posts, standing, wallBehind, portalAt, HEIGHT, S };
if (typeof module !== "undefined" && module.exports) module.exports = api;
if (typeof window !== "undefined") window.Archway = api;
})();

} };
MODULES["garland.js"] = { dir: "/site/tools/hallway-editor/render", run: function (module, exports, require, __dirname) {
/* The Christmas garland along the walls (l.garlands = [{ axis, line, a, b, baubles }], one swag a tile from a to b - 1).
   Shared by the drawing (render/hw3.js bakes it into the Christmas tiles, so walls and furniture in front cover it) and the editor
   (live-xmas.js: the one being laid, and finding a click), so the two can't disagree (9 Nov 2026).

   Each tile is ideas/christmas.js swag() pixel for pixel (i_swag.png), but able to climb: where the wall's top steps up, the wall going
   on up to a raised floor above, the rope rises across the higher tiles (at most 16 a tile, never above the wall) instead of staying level.
   Where along the wall: the middle of tile t is at t + 0.5 on both walls. (It used to be t + 1.5 on a "y" wall: a tile further along than
   the one laid, so it sat a tile to the left and followed the next tile's top, not its own.) */
(function () {
"use strict";
const GK = [10, 8, 8], GH = s => [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
const GN = (a, b) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); }, gsag = (u, w, z0, drop) => z0 - drop * 4 * (u / w) * (1 - u / w);
const BAUB = { red: ["c8352a", "ff8a78", "7a1b16"], gold: ["d6ad56", "fff4c8", "86601f"], blue: ["3a7ad6", "a8d0ff", "1f4a90"], silver: ["c9cdd4", "ffffff", "7a808a"], purple: ["8a3ac8", "d0a0ff", "4e1f7a"], pink: ["e0568c", "ffb0cc", "8a2450"], teal: ["2aa8a0", "a0f0e8", "146a64"] };
const ROW = ["..c..", ".KKK.", "KHGGK", "KGGGK", "KGGDK", ".KKK."];
/* one tile's pixels, relative to the picture's anchor: [x, y, [r, g, b]]. up: how much higher its far end hangs than its near end; back: the
   same for the tile before, which the holly's other half lies over. A level tile gives exactly i_swag.png's pixels. */
const memo = new Map();
/* the holly at a hook, drawn into a tile's pixels (u along, z up; lift: the rope's rise each side). mode "both": a leaf along the rope each
   way, as on every hook; "start" or "end": at the end of a run, one leaf lies back along the rope and the other hangs down off the end, so
   nothing sticks out past it (round a corner, into a doorway) and the rope never stops bare (9 Nov, his: finishing touches) */
function holly(shape0, lift, Z, mode) {
    /* at an end the cluster sits 4 in from it, so its berries and hanging leaf stay on its own wall: an even step, as the wall's slant drops a
       pixel every two along, so every pixel of the cluster keeps its place in the pattern; along the rope's own rise there */
    const du = mode === "start" ? 4 : mode === "end" ? -4 : 0, rise = Math.round(lift(du)), shape = paint => shape0(mark => paint((u, z, col) => mark(u + du, z + rise, col)));
    const leaf = (side, hang) => shape(mark => { for (let i = 0; i < 6; i++) { const wid = Math.round(2 * Math.sin((i + 1) / 7 * Math.PI)) + (i % 3 === 1 ? 1 : 0);
        if (!hang) { for (let j = -wid; j <= wid; j++) mark(side * (i + 1), Z + 1 + j - i * .3 + lift(side * (i + 1)), j === 0 ? GH("6cb05e") : (j > 0 ? GH("3f8a44") : GH("1c5426"))); continue; }
        /* hanging: it falls from the hook nearly straight, its width across, so it stays this side of the end */
        const cu = side * (1 + i * .15), cz = Z - i * 1.1; for (let j = -wid; j <= wid; j++) mark(cu + j, cz, j === 0 ? GH("6cb05e") : (j * side < 0 ? GH("3f8a44") : GH("1c5426"))); } });
    if (mode === "both") { leaf(-1, false); leaf(1, false); } else if (mode === "start") { leaf(1, false); leaf(-1, true); } else { leaf(-1, false); leaf(1, true); }
    shape(mark => { for (const [p, q] of [[0, 0], [2, -1], [-2, -1]]) for (const [e, f] of [[0, 0], [1, 0], [0, 1], [1, 1]]) mark(p + e, Z - 2 + q + f, e === 0 && f === 1 ? GH("ff8a78") : e === 1 && f === 0 ? GH("a81f16") : GH("e0352a")); });
}
const pen = () => { const px = new Map(), wall = (u, z, col) => px.set(Math.round(-u) + "," + Math.round(Math.floor(u / 2) - z), col);
    const shape = paint => { const seen = new Map(), mark = (u, z, col) => seen.set(Math.round(u) + "," + Math.round(z), col); paint(mark); for (const k of seen.keys()) { const [u, z] = k.split(",").map(Number); for (const [p, q] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!seen.has((u + p) + "," + (z + q))) wall(u + p, z + q, GK); } for (const [k, col] of seen) { const [u, z] = k.split(",").map(Number); wall(u, z, col); } };
    const list = () => { const out = []; for (const [k, col] of px) { const [x, y] = k.split(",").map(Number); out.push([x, y, col]); } return out; };
    return { px, wall, shape, list }; };
/* the end of a run: the holly alone, at the far end of its last tile (back: that tile's rise) */
function endCap(back) { const key = "end|" + back; if (memo.has(key)) return memo.get(key); const P = pen(); holly(P.shape, u => u >= 0 ? 0 : back * u / 16, 126, "end"); const out = P.list(); memo.set(key, out); return out; }
function tile(up, back, start) {
    const key = up + "|" + back + (start ? "|s" : ""); if (memo.has(key)) return memo.get(key);
    const px = new Map(), wall = (u, z, col) => px.set(Math.round(-u) + "," + Math.round(Math.floor(u / 2) - z), col);
    const shape = paint => { const seen = new Map(), mark = (u, z, col) => seen.set(Math.round(u) + "," + Math.round(z), col); paint(mark); for (const k of seen.keys()) { const [u, z] = k.split(",").map(Number); for (const [p, q] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!seen.has((u + p) + "," + (z + q))) wall(u + p, z + q, GK); } for (const [k, col] of seen) { const [u, z] = k.split(",").map(Number); wall(u, z, col); } };
    const W = 16, Z = 126, DROP = 3, lift = u => u >= 0 ? up * u / W : back * u / W, rope = u => gsag(u, W, Z, DROP) + lift(u);
    for (let u = 0; u < W; u += .5) { const z = rope(u);
        /* the rope's thickness is measured straight up the wall, so where it runs steeply on screen (the wall's own slant and the climb
           together) it went thin and stringy: thicken it by how much steeper than a level rope its climb runs (the swag's own dip left out, so a level tile is untouched), so it keeps its width across
           the rope. A level or gently climbing tile is unchanged (k = 1), so it stays i_swag.png (9 Nov, his: "a bit thin and mangled") */
        const s = .5 - up / W, k = Math.max(1, Math.hypot(1, s) / Math.hypot(1, .5));
        for (let d = -2.5 * k; d <= 2.5 * k + 1e-9; d += .5) { const e = d / k, n = GN(Math.round(u * 2), Math.round(e * 2) + 9), edge = Math.abs(e) > 2.2 - n * .8; if (edge && n < .6) continue; const col = e > 1.5 ? GH("6cb05e") : e > .5 ? (n > .5 ? GH("4fa858") : GH("3f8a44")) : e > -1 ? GH("2f7d3a") : GH("1c5426"); wall(u, z + d, col); } wall(u, z - 3 * k, GK); wall(u, z + 3 * k, [16, 34, 18]);
        /* climbing steeply, the needles would come apart into stripes: fill each half-step's rise */
        const z2 = rope(u + .5); for (let st = 1; st < Math.abs(z2 - z) - .5; st++) { const zz = z + Math.sign(z2 - z) * st; for (let d = -2 * k; d <= 2 * k + 1e-9; d += .5) { const e = d / k; wall(u, zz + d, e > 1.5 ? GH("6cb05e") : e > .5 ? GH("3f8a44") : e > -1 ? GH("2f7d3a") : GH("1c5426")); } } }
    /* holly where the tiles meet, each half lying along its own tile's rope; the first tile of a run gets an end's holly */
    holly(shape, lift, Z, start ? "start" : "both");
    const out = []; for (const [k, col] of px) { const [x, y] = k.split(",").map(Number); out.push([x, y, col]); }
    memo.set(key, out); return out;
}
/* where the rope hangs at each join along the run, from each tile's wall top (null: no wall there): never above the wall either side of
   it, and where the top steps, a climb of at most 16 a tile on the higher side, so the garland stays on the wall all the way up */
/* edges (optional): the height at a join where the drawing knows better than either tile's top, as under a floor above whose edge slopes
   from one height to the next (hw3.js works it out from the drawn edge); the climb limit still holds */
function joins(tops, edges) {
    const n = tops.length, E = [];
    for (let e = 0; e <= n; e++) { const a = e > 0 ? tops[e - 1] : null, b = e < n ? tops[e] : null; let v = a === null ? b : b === null ? a : Math.min(a, b); if (v !== null && edges && edges[e] !== null && edges[e] !== undefined) v = edges[e]; E.push(v); }
    const CLIMB = 16; for (let e = 0; e <= n; e++) if (E[e] !== null) for (let j = 0; j <= n; j++) if (E[j] !== null) E[e] = Math.min(E[e], E[j] + CLIMB * Math.abs(e - j));
    return E;
}
/* the middle of tile t along the wall, as a map point's two coordinates */
/* how far under the wall's top (or the underside of the floor above) the picture's anchor goes: 3, so the rope's top meets the edge
   in the dip and the holly at each hook tucks just behind it, hung from under the edge (9 Nov, his: they sat a few pixels low) */
const DOWN = 3;
const along = (g, t) => g.axis === "x" ? [t + .5, g.line] : [g.line, t + .5];
/* the whole garland's pixels: tops[i] is tile g.a + i's wall top; screen(x, y, z) is where a map point goes on screen; baubles: the colours
   chosen (map.baubles); edges: see joins(). Out: [{ t, px: [[X, Y, [r, g, b]], ...] }], a tile at a time, so each can be drawn in its own turn. */
function pixels(g, tops, screen, baubles, edges) {
    const E = joins(tops, edges), use = (baubles || Object.keys(BAUB)).filter(n => BAUB[n]), names = use.length ? use : Object.keys(BAUB), out = []; let n = 0;
    for (let t = g.a; t < g.b; t++) {
        const i = t - g.a; if (tops[i] === null || E[i] === null || E[i + 1] === null) continue;
        /* is this the first tile of a stretch, or the last (the run's ends, and either side of a gap with no wall) */
        const drawn = j => j >= 0 && j < tops.length && tops[j] !== null && E[j] !== null && E[j + 1] !== null, first = !drawn(i - 1), last = !drawn(i + 1);
        const p = along(g, t), s = screen(p[0], p[1], E[i] - DOWN), cx = Math.round(s[0]), cy = Math.round(s[1]);
        const up = Math.round(E[i + 1] - E[i]), back = i > 0 && E[i - 1] !== null ? Math.round(E[i] - E[i - 1]) : 0, flip = g.axis === "x", px = [];
        for (const [x, y, col] of tile(up, first ? 0 : back, first)) px.push([flip ? cx - 8 - x : cx + 8 + x, cy + 124 + y, col]);
        /* the far end of a stretch's last tile: its own holly, where the next tile's hook would be */
        if (last) { const q = along(g, t + 1), s2 = screen(q[0], q[1], E[i + 1] - DOWN), ex = Math.round(s2[0]), ey = Math.round(s2[1]); for (const [x, y, col] of endCap(up)) px.push([flip ? ex - 8 - x : ex + 8 + x, ey + 124 + y, col]); }
        /* a bauble in the dip of each tile's swag, half way up its climb */
        /* hung from the rope's underside in its own column: on a steep fall the rope is lower there than half way, and the bauble sat in it */
        if (g.baubles !== false) { const B = BAUB[names[n++ % names.length]], bx = cx - 2; let by = cy + 8 - Math.round(up / 2); for (const [x, y] of px) if (x === bx + 2 && y > by) by = y; ROW.forEach((r, j) => { for (let u = 0; u < 5; u++) { const ch = r[u]; if (ch === ".") continue; px.push([bx + u, by + j, ch === "K" ? [0, 0, 0] : ch === "c" ? GH("d6ad56") : ch === "H" ? GH(B[1]) : ch === "D" ? GH(B[2]) : GH(B[0])]); } }); }
        out.push({ t, mid: [cx, cy + 8 - Math.round(up / 2)], px });
    }
    return out;
}
const api = { tile, joins, pixels, along, BAUB };
if (typeof module !== "undefined" && module.exports) module.exports = api;
if (typeof window !== "undefined") window.HallwayGarlandArt = api;
})();

} };
MODULES["iso3d.js"] = { dir: "/site/tools/hallway-editor/ideas", run: function (module, exports, require, __dirname) {
/* A small ray-caster for making new furniture in the hallway's own projection: 16 units to a tile, screen x = x - y, screen y = (x + y) / 2 - z.
   Every pixel looks along (1,1,1), so there are no gaps or wobbly edges, and a 1px outline and flat shading bands make it read like the client's art.
   A material is { top, x, y, nx, ny, edge, line } of colours (x is the face looking +x, the darker visible side; y the one looking +y, the lighter), or a function (face, p) => colour. */
(function () {
"use strict";
const hex = h => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
const col = c => typeof c === "string" ? hex(c.replace("#", "")) : c;
let nextId = 1;
const box = (x0, x1, y0, y1, z0, z1, mat, o = {}) => ({ kind: "box", x0, x1, y0, y1, z0, z1, mat, id: nextId++, ...o });
const cyl = (cx, cy, r, z0, z1, mat, o = {}) => ({ kind: "cyl", cx, cy, r, z0, z1, mat, id: nextId++, ...o });
const ball = (cx, cy, cz, r, mat, o = {}) => ({ kind: "ball", cx, cy, cz, r, mat, id: nextId++, ...o });
/* flat tones for a material from three colours, plus an outline */
const M = (top, y, x, edge = "1c1103", extra = {}) => ({ top: col(top), y: col(y), x: col(x), edge: col(edge), ...extra });

/* the last point along the ray still inside the primitive, seen from the camera: returns [t, face, local p] */
function hit(pr, ox, oy, oz) {
    if (pr.kind === "box") {
        let px = ox, py = oy, dx = 1, dy = 1;
        if (pr.rot) { const a = -pr.rot, c = Math.cos(a), s = Math.sin(a), rx = ox - pr.px, ry = oy - pr.py; px = pr.px + rx * c - ry * s; py = pr.py + rx * s + ry * c; dx = c - s; dy = s + c; }
        let tN = -1e9, tF = 1e9, face = null;
        const ax = (o, d, a, b, plus, minus) => { if (Math.abs(d) < 1e-9) { if (o < a || o > b) tN = 1e9; return; } const t1 = (a - o) / d, t2 = (b - o) / d, lo = Math.min(t1, t2), hi = Math.max(t1, t2); if (lo > tN) tN = lo; if (hi < tF) { tF = hi; face = t2 > t1 ? plus : minus; } };
        ax(px, dx, pr.x0, pr.x1, "x", "nx"); ax(py, dy, pr.y0, pr.y1, "y", "ny"); ax(oz, 1, pr.z0, pr.z1, "top", "bottom");
        if (tN > tF) return null;
        return [tF, face, [px + dx * tF, py + dy * tF, oz + tF]];
    }
    if (pr.kind === "cyl") {
        const fx = ox - pr.cx, fy = oy - pr.cy, a = 2, b = 2 * (fx + fy), c = fx * fx + fy * fy - pr.r * pr.r, D = b * b - 4 * a * c; if (D < 0) return null;
        const q = Math.sqrt(D), lo = (-b - q) / (2 * a), hi = (-b + q) / (2 * a), zl = pr.z0 - oz, zh = pr.z1 - oz, tN = Math.max(lo, zl), tF = Math.min(hi, zh); if (tN > tF) return null;
        const p = [ox + tF, oy + tF, oz + tF]; return [tF, tF === zh ? "top" : "side", p, [(p[0] - pr.cx) / pr.r, (p[1] - pr.cy) / pr.r, 0]];
    }
    const fx = ox - pr.cx, fy = oy - pr.cy, fz = oz - pr.cz, a = 3, b = 2 * (fx + fy + fz), c = fx * fx + fy * fy + fz * fz - pr.r * pr.r, D = b * b - 4 * a * c; if (D < 0) return null;
    const t = (-b + Math.sqrt(D)) / (2 * a), p = [ox + t, oy + t, oz + t]; return [t, "side", p, [(p[0] - pr.cx) / pr.r, (p[1] - pr.cy) / pr.r, (p[2] - pr.cz) / pr.r]];
}
/* round things: flat bands by the light, which falls from the upper left */
function bands(mat, n) {
    const L = [-.35, .62, .7], l = (n[0] * L[0] + n[1] * L[1] + n[2] * L[2]);
    const r = mat.ramp; const i = Math.max(0, Math.min(r.length - 1, Math.floor((l + .35) / 1.35 * r.length))); return col(r[i]);
}
/* the extents of a scene on screen */
function bounds(prims) {
    let a = 1e9, b = -1e9, c = 1e9, d = -1e9;
    const add = (x, y, z) => { const sx = x - y, sy = (x + y) / 2 - z; a = Math.min(a, sx); b = Math.max(b, sx); c = Math.min(c, sy); d = Math.max(d, sy); };
    for (const p of prims) {
        if (p.kind === "box") { const R = p.rot ? Math.hypot(Math.max(Math.abs(p.x0 - p.px), Math.abs(p.x1 - p.px)), Math.max(Math.abs(p.y0 - p.py), Math.abs(p.y1 - p.py))) : 0; const xs = p.rot ? [p.px - R, p.px + R] : [p.x0, p.x1], ys = p.rot ? [p.py - R, p.py + R] : [p.y0, p.y1]; for (const x of xs) for (const y of ys) for (const z of [p.z0, p.z1]) add(x, y, z); }
        else if (p.kind === "cyl") for (const s of [-1, 1]) for (const u of [-1, 1]) for (const z of [p.z0, p.z1]) add(p.cx + s * p.r, p.cy + u * p.r, z);
        else for (const s of [-1, 1]) for (const u of [-1, 1]) for (const v of [-1, 1]) add(p.cx + s * p.r, p.cy + u * p.r, p.cz + v * p.r);
    }
    return { x0: Math.floor(a) - 2, x1: Math.ceil(b) + 2, y0: Math.floor(c) - 2, y1: Math.ceil(d) + 2 };
}
/* opt.wall = { at, inside(y, z) }: a wall in the plane x=at. Anything behind it only shows through where inside() says so.
   opt.wallY = { at, inside(x, z) }: the same for a wall in the plane y=at. */
function render(prims, opt = {}) {
    const B = opt.bounds || bounds(prims), w = B.x1 - B.x0, h = B.y1 - B.y0, rgba = new Uint8ClampedArray(w * h * 4), ids = new Int32Array(w * h), depth = new Float32Array(w * h), edge = new Array(w * h), lines = new Uint8Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const sx = i + B.x0 + .5, sy = j + B.y0 + .5, ox = sy + sx / 2, oy = sy - sx / 2, oz = 0;
        let best = null, bp = null;
        for (const pr of prims) { const r = hit(pr, ox, oy, oz); if (r && (!best || r[0] > best[0])) { best = r; bp = pr; } }
        const W = opt.wall, Wy = opt.wallY;
        if (W) { const t = W.at - ox; if ((!best || best[0] < t + 1e-6) && !W.inside(oy + t, oz + t)) continue; }
        if (Wy) { const t = Wy.at - oy; if ((!best || best[0] < t + 1e-6) && !Wy.inside(ox + t, oz + t)) continue; }
        if (!best) continue;
        const m = bp.mat, p = best[2]; let c = typeof m === "function" ? m(best[1], p, best[3]) : (best[1] === "top" && m.top) ? m.top : (best[3] && m.ramp) ? bands(m, best[3]) : (m[best[1]] || m.x);
        if (typeof c === "function") c = c(best[1], p, best[3]);
        if (m.tex) { const t = m.tex(best[1], p); if (t) c = col(t); }
        if (!c) continue; c = col(c); if (opt.light) c = opt.light(c, p);
        depth[j * w + i] = best[0]; const q = (j * w + i) * 4; rgba[q] = c[0]; rgba[q + 1] = c[1]; rgba[q + 2] = c[2]; rgba[q + 3] = 255; ids[j * w + i] = bp.id + (bp.creases ? ({ top: 0, x: 1000000, y: 2000000, nx: 3000000, ny: 4000000 }[best[1]] || 0) : 0); edge[j * w + i] = m.edge || null; lines[j * w + i] = m.noLine ? 0 : 1;
    }
    /* the outline: the last pixel of an object against anything further away or empty */
    const out = new Uint8ClampedArray(rgba);
    const lum = (i) => i;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const a = j * w + i; if (!ids[a]) continue;
        const open = (x, y) => x < 0 || y < 0 || x >= w || y >= h || !ids[y * w + x];
        const q = a * 4, e = edge[a];
        if (e && (open(i - 1, j) || open(i + 1, j) || open(i, j - 1) || open(i, j + 1))) { out[q] = e[0]; out[q + 1] = e[1]; out[q + 2] = e[2]; continue; }
        if (e && opt.depthEdge) { let hit2 = false; for (const [x, y] of [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]]) { if (x < 0 || y < 0 || x >= w || y >= h) continue; if (depth[j * w + i] - depth[y * w + x] > 1.6) { hit2 = true; break; } } if (hit2) { out[q] = e[0]; out[q + 1] = e[1]; out[q + 2] = e[2]; continue; } }
        /* a darker line where one part meets another, on the far side only */
        if (opt.crease !== false && lines[a]) for (const [x, y] of [[i + 1, j], [i, j + 1]]) { if (x < w && y < h && ids[y * w + x] && ids[y * w + x] !== ids[a]) { const nb = (y * w + x) * 4; if (rgba[q] + rgba[q + 1] + rgba[q + 2] >= rgba[nb] + rgba[nb + 1] + rgba[nb + 2] - 8) { out[q] *= .62; out[q + 1] *= .62; out[q + 2] *= .62; break; } } }
    }
    return { w, h, ox: -B.x0, oy: -B.y0, rgba: out };
}
const api = { box, cyl, ball, M, render, bounds, col, hex };
/* in node, and in the page as window.Iso3d (the window snow, live-xmas.js) */
if (typeof module !== "undefined" && module.exports) module.exports = api;
if (typeof window !== "undefined") window.Iso3d = api;
})();

} };
MODULES["hall-window.js"] = { dir: "/site/tools/hallway-editor/render", run: function (module, exports, require, __dirname) {
/* A window in the wall: frame in the wall's own wood, a clean board along the bottom, dark inner frame, glazing bars. Any width, bottom and top.
   Drawn once per size with the same small ray-caster the other new pieces were made with, and shared by the drawing and nothing else.
   Its art is for a wall running along y; hw3.js mirrors it for the other. */
(function () {
"use strict";
const iso = typeof window !== "undefined" && window.Iso3d ? window.Iso3d : require("../ideas/iso3d.js"), { box, M, render, col } = iso;
const groove = (face, p) => { if (face === "x") return Math.floor(p[1] + 400) % 6 === 0 ? "34180b" : Math.floor(p[1] + 400) % 6 === 3 ? "593422" : "452313"; if (face === "y") return Math.floor(p[0] + 400) % 6 === 0 ? "452313" : "593422"; return null; };
const cache = new Map();
function barsOf(W) { return Math.max(1, Math.round(W / 26)); }
function railsOf(b, top) { return top - b > 90 ? [b + (top - b) * .33, b + (top - b) * .66] : [b + (top - b) * .55]; }
function art(W, bottom, top) {
    const key = W + "," + bottom + "," + top; if (cache.has(key)) return cache.get(key);
    const FR = { top: col("93705a"), y: col("593422"), x: col("452313"), ny: col("34180b"), nx: col("34180b"), edge: col("120704") }, DK = M("593422", "452313", "34180b", "120704"), RL = { top: col("93705a"), y: col("765444"), x: col("5f3f2e"), edge: col("120704") };
    const ps = [], Hh = top, b = bottom, bars = barsOf(W);
    ps.push(box(-10, 0, -3, 0, b, Hh, { ...FR, y: col("593422") }));
    if (b) ps.push(box(-10, 6, -5, W + 5, b - 3, b + 1, RL)); else ps.push(box(-10, 4, -4, W + 4, 0, 3, RL));
    const y0 = b ? b + 1 : 3;
    ps.push(box(0, 3.5, -4, 1, y0, Hh + 3, { ...FR, tex: groove }), box(0, 3.5, W - 1, W + 4, y0, Hh + 3, { ...FR, tex: groove }));
    ps.push(box(0, 5, -5, W + 5, Hh, Hh + 4, RL));
    ps.push(box(-3, -1, 1, 2, y0, Hh, DK), box(-3, -1, W - 2, W - 1, y0, Hh, DK), box(-3, -1, 1, W - 1, Hh - 2, Hh, DK), box(-3, -1, 1, W - 1, y0, y0 + 2, DK));
    for (let i = 1; i <= bars; i++) { const y = W * i / (bars + 1); ps.push(box(-5, -3, y - 1, y + 1, y0, Hh, FR)); }
    for (const z of railsOf(b, Hh)) ps.push(box(-5, -3, 1, W - 1, z - 1, z + 1, FR));
    const s = render(ps, { wall: { at: 0, inside: (y, z) => y > 0 && y < W && z >= y0 && z < Hh } });
    if (cache.size > 60) cache.clear(); cache.set(key, s); return s;
}
/* the sun comes in at this slant, and through the panes only */
const SUN = [1, .34, -.92];
function litByWindow(W, b, top, wy, wz) { if (wy < 1 || wy > W - 1 || wz < b + 2 || wz > top - 2) return false; const bars = barsOf(W); for (let i = 1; i <= bars; i++) if (Math.abs(wy - W * i / (bars + 1)) < 1.3) return false; for (const z of railsOf(b, top)) if (Math.abs(wz - z) < 1.3) return false; return true; }
/* which part of the grounds each window looks on: centres in the hotel view's picture */
const PLACES = { lawn: [640, 350], road: [480, 400], maze: [560, 430], park: [340, 320] };
/* a window with no view picked (14 Nov 2026, his: "All windows show the same view outside") looks out at the part of the grounds behind
   where it stands: its place on the screen picks the middle of what it shows, so windows side by side show neighbouring parts of one view,
   and windows far apart different ones. Kept inside the picture (720 x 498), right of the hotel itself (its orange front filled the glass), and
   low enough to take in the grounds as well as the skyline.
   sx, sy are the map's own screen position (w.S less the buffer origin w.ox, w.oy), never pixels in the clipped buffer: those moved with the
   render tile, so the editor's and the published tiles showed different views, split down tile seams (14 Nov scan, renderer 1) */
const placeFor = (sx, sy, wide, tall) => {
    const W = 720, H = 498, x0 = Math.max(wide / 2 + 10, 310), x1 = W - wide / 2 - 10, y0 = Math.max(tall / 2, 290), y1 = Math.min(H - tall / 2, 380);      // right of the hotel: skyline, lawn, car park, road, maze
    const span = x1 - x0, x = x0 + (((Math.round(sx * .45) % span) + span) % span), ys = y1 - y0, y = y0 + (((Math.round(sy * .25) % Math.max(1, ys)) + ys) % Math.max(1, ys));
    return [Math.round(x), Math.round(y)];
};
const api = { art, SUN, litByWindow, PLACES, placeFor };
/* in node, and in the page as window.HallWindow: the window snow falls only where the view shows past this frame */
if (typeof module !== "undefined" && module.exports) module.exports = api;
if (typeof window !== "undefined") window.HallWindow = api;
})();

} };
MODULES["furni-parts.js"] = { dir: "/site/tools/hallway-editor", run: function (module, exports, require, __dirname) {
/* What each piece of hallway furniture is made of, shared by the drawing (render/hw3.js) and the
   editor (ghosts, selecting, walking), so the two can't disagree.

   A placed piece is { k, x, y, len?, rot? }.
   len: how many tiles long a sofa, table or planter is. The client cuts these into an end, repeatable
        middles and another end, so they can be any length.
   rot: quarter turns. The client only draws each piece from one or two sides and mirrors it for the
        others, as the game does, so most pieces have two ways round and chairs have four. */
"use strict";
(function (root) {
    const ROWS = {
        sofa: {
            def: 2, min: 2, flip: true,
            part: (i, n) => i === 0 ? ["hw_sofa1_a_0_2_0"] : i === n - 1 ? ["hw_sofa3_a_0_2_0", "hw_sofa3_b_0_2_0"] : ["hw_sofa2_a_0_2_0"]
        },
        table: {
            def: 3, min: 2, flip: false,
            part: (i, n) => i === 0 ? ["hw_table1_a_0_0_0"] : i === n - 1 ? ["hw_table3_a_0_0_0"] : ["hw_table2_a_0_0_0"]
        },
        ero: {
            def: 2, min: 2, flip: false,
            part: (i, n) => i === 0 ? ["hw_ero1_a_0_0_0"] : i === n - 1 ? ["hw_ero5_a_0_0_0"] : ["hw_ero" + (2 + (i - 1) % 3) + "_a_0_0_0"]
        }
    };
    /* the same planter in other materials: see make-planters.js */
    for (const v of ["stone", "walnut", "evergreen", "flower"]) ROWS["ero_" + v] = { def: 2, min: 2, flip: false, part: (i, n) => ["hwv_" + v + (i === 0 ? 1 : i === n - 1 ? 5 : 2 + (i - 1) % 3) + "_a_0_0_0"] };
    /* Planter corners (28 Nov 2026, his): where a run along x meets one along y. The front corner (nearest you) and the back corner (furthest)
       are a tile of their own, k + "_cf" / k + "_cb", made by make-planter-corners.js; the runs either side end there with no cap (a prop's
       ends: 1 its first tile, 2 its last, drawn as a middle piece). editor.js joinPlanters lays them out */
    const PLANTER_KINDS = { ero: "ero", ero_stone: "stone", ero_walnut: "walnut", ero_evergreen: "evergreen", ero_flower: "flower" };
    const CORNERS = {}; for (const [k, m] of Object.entries(PLANTER_KINDS)) { CORNERS[k + "_cf"] = { of: k, side: "front", names: ["hwc_" + m + "_front"] }; CORNERS[k + "_cb"] = { of: k, side: "back", names: ["hwc_" + m + "_back"] }; }
    /* drawn by render/rope-barrier.js, not from the client's sprites */
    ROWS.rope = { def: 3, min: 2, flip: false, part: () => [] };
    /* the rope railing (27 Nov 2026): the barrier repeated, one shared pole between each length of rope, drawn by the same file */
    ROWS.roperail = { def: 6, min: 2, flip: false, part: () => [] };
    /* the freestanding archway: drawn by render/hw3.js archwayArt, any length from 3 tiles */
    ROWS.archway = { def: 6, min: 3, flip: false, part: () => [] };
    /* one piece of art lying across three tiles: it doesn't stretch */
    ROWS.trophy = { def: 3, min: 3, max: 3, flip: false, part: () => [] };
    /* The Leet Show's poster stand: four tiles, its own picture each way round (render/hw3.js) */
    ROWS.leetstand = { def: 4, min: 4, max: 4, flip: false, part: () => [] };
    ROWS.leetstand2 = { def: 2, min: 2, max: 2, flip: false, part: () => [] };
    /* the two-tile Christmas tree (9 Nov 2026): stands across both, either way round */
    ROWS.xmasfir2 = { def: 2, min: 2, max: 2, flip: false, part: () => [] };
    /* the Events Gallery's lobby furniture (12 Nov 2026): the Game Hall's sofa as a run (an end, middles, the other end) and its oval table,
       one piece on two tiles (the half sprite on the far tile), recoloured by make-gallery-art.js */
    ROWS.ghsofa = { def: 3, min: 2, flip: false, part: (i, n) => [i === 0 ? "gh_sofaa_a_0_4_0" : i === n - 1 ? "gh_sofac_a_0_4_0" : "gh_sofab_a_0_4_0"] };
    ROWS.ghoval = { def: 2, min: 2, max: 2, flip: true, part: i => [i === 0 ? "gh_tablea_a_0_6_0" : "gh_table_a_0_6_0"] };
    const SINGLES = {
        ghchair: ["gh_chair_a_0_4_0"], ghlowtable: ["gh_sofatable_a_0_4_0"], gh_plinth_marble: [], gh_plinth_black: [], gh_plinth_column: [], gh_placard: [],
        plant_yukka: [], plant_fruittree: [], plant_bigcactus: [], plant_minibonsai: [], plant_pineapple: [], mark_year: [], mark_year_steel: [],
        plant: ["hw_plant_a_0_0_0"], statue: ["hw_statue_a_0_0_0"], fountain: ["hw_fountain_a_0_0_0"],
        plant_palm: [], plant_orange: [], plant_bonsai: [], plant_roses: [], plant_cactus: [], plant_bay: [], plant_sunflower: [], barstool: [], rarecase: [], arcade_ff: [], arcade_pura: [], arcade_guess: [], arcade_odd: [], arcade_scout: [], arcade_quiz: [], tablelamp: [], xmastree: [], xmaslantern: [], xmassmalltree: [], xmasdrinks: [], xmasduck: [], snowman: [], gift1: [], xmasfir: [], gift5: [], gift6: [], gift7: [], gift8: [], gift9: [], gift10: [], gift11: [], gift2: [], gift3: [], gift4: [], mark_scuff: [], mark_tile: [], mark_arrow: [], shelf: ["hw_shelf_a_0_4_0"], cabinet: ["hw_closet1_a_0_2_0"], water: ["hw_watermatic_a_0_4_0"],
        pillar: ["pillar1_a_0_0_0"], pillartall: ["pillar1_a_0_0_0"], smtable: ["hw_smtble_a_0_0_0"], ballpost: ["pillar0_a_0_0_0"]
    };
    const FLIPPED = { cabinet: true };
    const CHAIR = [[2, false], [2, true], [0, true], [0, false]];          // clockwise: the client's side, and its mirror

    /* the pieces drawn from one picture that the renderer never mirrors look the same every way round: one turn, so R and Shift say so rather than
       writing a turn that changes nothing (10 Nov scan, editor 14). The two-tile tree does turn: it lies along x or y */
    const SAME_ROUND = k => k.startsWith("plant_") || !!CORNERS[k] || k.startsWith("gh_plinth_") || /^gift\d+$/.test(k) || (k.startsWith("xmas") && k !== "xmasfir2") || k === "snowman";
    const turns = k => k === "chair" || k === "mark_arrow" || k === "barstool" ? 4 : (k === "mark_scuff" || k === "mark_tile" || k === "lamp" || k === "tablelamp" || k === "pillar" || k === "pillartall" || k === "smtable" || k === "ballpost" || SAME_ROUND(k)) ? 1 : 2;
    const rotOf = p => { const t = turns(p.k); return (((p.rot || 0) % t) + t) % t; };
    const lengthOf = p => { const r = ROWS[p.k]; return r ? (r.max ? r.max : Math.max(r.min, p.len || r.def)) : 1; };

    /* Hallway II (28 Nov 2026, his): the same sprites in the client's second Hallway palette, kept beside them as "h2_" + name (made by
       make-hallway2-art.js, placed with the original's registration point). A pillar, tall pillar or ball post has it as its own choice
       (colours: "hallway2"); the gallery's lobby sofas and armchairs take it with the gallery's Hallway II look (look: the map's style). */
    const H2_OWN = new Set(["pillar", "pillartall", "ballpost"]), H2_LOOK = new Set(["ghsofa", "ghchair"]);
    const h2Colours = (p, look) => (H2_OWN.has(p.k) && p.colours === "hallway2") || (H2_LOOK.has(p.k) && look === "hallway2");
    const h2Name = n => "h2_" + n, baseName = n => String(n).startsWith("h2_") ? String(n).slice(3) : n;
    /* the sprites, tile by tile, in drawing order. Mirroring a row about its first tile turns a run
       along x into a run along y, so the pieces still meet. look: the map's style, for the pieces that follow it */
    function parts(p, look) {
        const out = parts0(p);
        if (h2Colours(p, look)) for (const q of out) q.names = q.names.map(h2Name);
        return out;
    }
    function parts0(p) {
        const r = ROWS[p.k], rot = rotOf(p);
        if (r) {
            const n = lengthOf(p), out = [];
            /* an end that runs on into a planter corner has no cap: the middle piece there */
            const open = i => ((p.ends & 1) && i === 0) || ((p.ends & 2) && i === n - 1);
            for (let i = 0; i < n; i++) out.push({ names: open(i) ? r.part(1, 3) : r.part(i, n), x: rot ? p.x : p.x + i, y: rot ? p.y + i : p.y, flip: rot ? !r.flip : r.flip });
            return out;
        }
        if (p.k === "chair") {
            const [d, flip] = CHAIR[rot];
            return [{ names: ["hw_chair_a_0_" + d + "_0", "hw_chair_b_0_" + d + "_0"], x: p.x, y: p.y, flip }];
        }
        if (CORNERS[p.k]) return [{ names: CORNERS[p.k].names, x: p.x, y: p.y, flip: false }];
        const s = SINGLES[p.k]; if (!s) return [];
        return [{ names: s, x: p.x, y: p.y, flip: rot ? !FLIPPED[p.k] : !!FLIPPED[p.k] }];
    }
    /* the tiles it stands on */
    function tiles(p) {
        if (ROWS[p.k]) return parts(p).map(q => [q.x, q.y]);
        /* an arrow tile is one of the floor's big squares, which start on even tiles */
        if (p.k === "mark_arrow") { const x = p.x - (p.x & 1), y = p.y - (p.y & 1); return [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]]; }
        if (p.k === "mark_year") { const out = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) out.push([p.x + i, p.y + j]); return out; }
        if (p.k === "fountain" || p.k === "statue" || p.k === "xmasfir4") return [[p.x, p.y], [p.x + 1, p.y], [p.x, p.y + 1], [p.x + 1, p.y + 1]];
        return [[p.x, p.y]];
    }
    /* A maze's name for its door: the archive's with its glyphs and decoration off ("*ÕMaze EmpireÕ*" is Maze Empire's door), as render/hw.js's clean() has it */
    const mazeName = n => String(n || "").replace(/[^\x20-\x7e]/g, "").replace(/\*/g, "").replace(/\[|\]/g, "").trim().replace(/\s+/g, " ");
    const api = { ROWS, PLANTER_KINDS, CORNERS, parts, tiles, turns, rotOf, lengthOf, mazeName, h2Colours, h2Name, baseName, H2_OWN, H2_LOOK };
    /* What changes at Christmas, read from the same data the renderer goes by (9 Nov scan, build 2): render/hw3.js's XMAS_K props
       are only drawn under a "+x" light, every wall item whose wall-items.js entry has xmas likewise (i_swag was missing from the
       old hand list), a window shows snow, a statue becomes the giant tree, and the level's garlands are baked in */
    const XMAS_K = new Set(["xmastree", "xmaslantern", "xmassmalltree", "xmasdrinks", "xmasduck", "snowman", "gift1", "gift2", "gift3", "gift4", "gift5", "gift6", "gift7", "gift8", "gift9", "gift10", "gift11", "xmasfir", "xmasfir2", "xmasfir4"]);
    let wallDefs = null;      // looked up the first time it's asked: on the page wall-items.js loads after this file
    const wallDef = k => { if (!wallDefs) { const L = typeof module !== "undefined" && module.exports ? require("./wall-items.js") : root.WALL_ITEMS; if (!L) return null; wallDefs = new Map(L.map(i => [i.id, i])); } return wallDefs.get(k) || null; };
    const xmasWallItem = k => k === "i_window" || !!(wallDef(k) || {}).xmas;
    api.XMAS_K = XMAS_K; api.xmasWallItem = xmasWallItem;
    /* whether a "+x" set is worth drawing at all: the same things xmasTiles gives squares to */
    api.hasXmas = map => (map.stairs || []).some(st => st.garland) || (map.levels || []).some(l => (l.garlands || []).length || (l.props || []).some(p => p.k === "statue" || XMAS_K.has(p.k)) || (l.wallItems || []).some(q => xmasWallItem(q.k)));
    /* the squares of the picture Christmas changes, so the Warren's publish draws "+x" only there */
    api.xmasTiles = (map, size = 512) => { const out = new Set(), add = (x, y, l, r, u, d) => { for (let ty = Math.floor((y - u) / size); ty <= Math.floor((y + d) / size); ty++) for (let tx = Math.floor((x - l) / size); tx <= Math.floor((x + r) / size); tx++) out.add(tx + "," + ty); }, S = (x, y, z) => [(x - y) * 16, (x + y) * 8 - z];
        for (const l of map.levels) { const z = l.k * 163; for (const p of l.props || []) if (p.k === "statue") { const q = S(p.x + 1, p.y + 1, z); add(q[0], q[1], 250, 250, 400, 130); }      /* the giant tree in its place, and its glow */
            for (const p of l.props || []) if (XMAS_K.has(p.k)) { const q = S(p.x + .5, p.y + .5, z); add(q[0], q[1], 110, 110, 160, 70); } for (const q of l.wallItems || []) if (xmasWallItem(q.k)) { const a = q.axis === "y" ? S(q.line, q.at, z) : S(q.at, q.line, z); add(a[0], a[1], 120, 120, 200, 60); }
            for (const g of l.garlands || []) for (let t = g.a; t < g.b; t++) { const a = g.axis === "y" ? S(g.line, t + .5, z) : S(t + .5, g.line, z); add(a[0], a[1], 40, 40, 260, 40); } }
        /* the garland wound round a staircase's banisters (9 Nov 2026): the flight and its landing, from its foot to the rail's top */
        for (const st of map.stairs || []) { if (!st.garland) continue; const low = map.levels.find(l => l.id === st.low); if (!low) continue; const z = low.k * 163;
            const r = st.kind === "straight" ? [st.a, st.y - 10, st.b, st.y] : st.kind === "turn" ? [st.a - 4, st.y - 10, st.b, st.y] : st.kind === "side" ? [st.x - 10, st.a, st.x, st.b] : [st.x - 10, st.a - 4, st.x, st.b];
            for (const [x, y] of [[r[0], r[1]], [r[2], r[1]], [r[0], r[3]], [r[2], r[3]]]) { const q = S(x, y, z); add(q[0], q[1], 60, 60, 260, 60); } }
        return out; };
    /* the squares of the picture a floor below ground can be seen in, so the failing lights only draw those */
    api.basementTiles = (map, size = 512) => { const out = new Set(); for (const l of map.levels) { if (l.k >= 0) continue; const z = l.k * 163; for (const c of l.cells || []) { const [cx, cy] = c.split(",").map(Number), x = (cx - cy) * 32, y = (cx + cy) * 16 - z; for (let ty = Math.floor((y - 200) / size); ty <= Math.floor((y + 40) / size); ty++) for (let tx = Math.floor((x - 40) / size); tx <= Math.floor((x + 40) / size); tx++) out.add(tx + "," + ty); } } return out; };
    if (typeof module !== "undefined" && module.exports) module.exports = api; else root.FurniParts = api;
})(typeof window !== "undefined" ? window : globalThis);

} };
MODULES["wall-items.js"] = { dir: "/site/tools/hallway-editor", run: function (module, exports, require, __dirname) {
/* made by make-wall-items.js, make-ideas-art.js and make-gallery-art.js */
(function () { const L = [{"id":"h_painting1","name":"Stormy seas","kind":"painting","x":{"w":58,"h":60,"layers":[{"f":"h_painting1.png","x":-29,"y":-30,"flip":0}]},"y":{"w":58,"h":60,"layers":[{"f":"h_painting1.png","x":-29,"y":-30,"flip":1}]}},{"id":"h_painting2","name":"Glass panel","kind":"painting","x":{"w":48,"h":62,"layers":[{"f":"h_painting2.png","x":-24,"y":-31,"flip":0}]},"y":{"w":48,"h":62,"layers":[{"f":"h_painting2.png","x":-24,"y":-31,"flip":1}]}},{"id":"h_pntg","name":"Little gilt frames","kind":"painting","x":{"w":58,"h":44,"layers":[{"f":"h_pntg.png","x":-29,"y":-22,"flip":0}]},"y":{"w":58,"h":44,"layers":[{"f":"h_pntg.png","x":-29,"y":-22,"flip":1}]}},{"id":"p_calm_seas","name":"Calm seas at sunset","kind":"custom","x":{"w":56,"h":66,"layers":[{"f":"p_calm_seas.png","x":-28,"y":-33,"flip":0}]},"y":{"w":56,"h":66,"layers":[{"f":"p_calm_seas.png","x":-28,"y":-33,"flip":1}]}},{"id":"p_moonlit_maze","name":"Moonlit maze","kind":"custom","x":{"w":56,"h":66,"layers":[{"f":"p_moonlit_maze.png","x":-28,"y":-33,"flip":0}]},"y":{"w":56,"h":66,"layers":[{"f":"p_moonlit_maze.png","x":-28,"y":-33,"flip":1}]}},{"id":"p_gentleman_rat","name":"The founder","kind":"custom","x":{"w":38,"h":65,"layers":[{"f":"p_gentleman_rat.png","x":-19,"y":-32,"flip":0}]},"y":{"w":38,"h":65,"layers":[{"f":"p_gentleman_rat.png","x":-19,"y":-32,"flip":1}]}},{"id":"p_golden_key","name":"The golden key","kind":"custom","x":{"w":38,"h":65,"layers":[{"f":"p_golden_key.png","x":-19,"y":-32,"flip":0}]},"y":{"w":38,"h":65,"layers":[{"f":"p_golden_key.png","x":-19,"y":-32,"flip":1}]}},{"id":"p_maze_plan","name":"Plan of the maze","kind":"custom","x":{"w":46,"h":61,"layers":[{"f":"p_maze_plan.png","x":-23,"y":-30,"flip":0}]},"y":{"w":46,"h":61,"layers":[{"f":"p_maze_plan.png","x":-23,"y":-30,"flip":1}]}},{"id":"p_autumn_wood","name":"Autumn wood","kind":"custom","x":{"w":42,"h":55,"layers":[{"f":"p_autumn_wood.png","x":-21,"y":-27,"flip":0}]},"y":{"w":42,"h":55,"layers":[{"f":"p_autumn_wood.png","x":-21,"y":-27,"flip":1}]}},{"id":"p_still_life","name":"Flowers in a blue jug","kind":"custom","x":{"w":34,"h":57,"layers":[{"f":"p_still_life.png","x":-17,"y":-28,"flip":0}]},"y":{"w":34,"h":57,"layers":[{"f":"p_still_life.png","x":-17,"y":-28,"flip":1}]}},{"id":"p_old_mountains","name":"Mountains at dawn","kind":"custom","x":{"w":52,"h":60,"layers":[{"f":"p_old_mountains.png","x":-26,"y":-30,"flip":0}]},"y":{"w":52,"h":60,"layers":[{"f":"p_old_mountains.png","x":-26,"y":-30,"flip":1}]}},{"id":"p_gilt_trio","name":"Little gilt pictures","kind":"custom","x":{"w":58,"h":44,"layers":[{"f":"p_gilt_trio.png","x":-29,"y":-22,"flip":0}]},"y":{"w":58,"h":44,"layers":[{"f":"p_gilt_trio.png","x":-29,"y":-22,"flip":1}]}},{"id":"i_peel_small","name":"Torn paper: small corner","kind":"tell","tell":true,"h":64,"x":{"w":17,"h":20,"layers":[{"f":"i_peel_small.png","x":-8,"y":-8,"flip":1}]},"y":{"w":17,"h":20,"layers":[{"f":"i_peel_small.png","x":-8,"y":-8,"flip":0}]}},{"id":"i_peel_corner","name":"Torn paper: bigger corner","kind":"tell","tell":true,"h":96,"x":{"w":34,"h":47,"layers":[{"f":"i_peel_corner.png","x":-17,"y":-21,"flip":1}]},"y":{"w":34,"h":47,"layers":[{"f":"i_peel_corner.png","x":-17,"y":-21,"flip":0}]}},{"id":"i_peel_strip","name":"Torn paper: hanging strip","kind":"tell","tell":true,"h":108,"x":{"w":38,"h":68,"layers":[{"f":"i_peel_strip.png","x":-19,"y":-32,"flip":1}]},"y":{"w":38,"h":68,"layers":[{"f":"i_peel_strip.png","x":-19,"y":-32,"flip":0}]}},{"id":"i_peel_patch","name":"Torn paper: ripped patch","kind":"tell","tell":true,"h":80,"x":{"w":51,"h":67,"layers":[{"f":"i_peel_patch.png","x":-25,"y":-34,"flip":1}]},"y":{"w":51,"h":67,"layers":[{"f":"i_peel_patch.png","x":-25,"y":-34,"flip":0}]}},{"id":"i_ghost_tall","name":"Picture mark: tall","kind":"tell","tell":true,"h":76,"x":{"w":26,"h":47,"layers":[{"f":"i_ghost_tall.png","x":-13,"y":-24,"flip":1}]},"y":{"w":26,"h":47,"layers":[{"f":"i_ghost_tall.png","x":-13,"y":-24,"flip":0}]}},{"id":"i_ghost_oval","name":"Picture mark: oval","kind":"tell","tell":true,"h":76,"x":{"w":24,"h":40,"layers":[{"f":"i_ghost_oval.png","x":-12,"y":-20,"flip":1}]},"y":{"w":24,"h":40,"layers":[{"f":"i_ghost_oval.png","x":-12,"y":-20,"flip":0}]}},{"id":"i_ghost_wide","name":"Picture mark: wide","kind":"tell","tell":true,"h":76,"x":{"w":54,"h":52,"layers":[{"f":"i_ghost_wide.png","x":-27,"y":-26,"flip":1}]},"y":{"w":54,"h":52,"layers":[{"f":"i_ghost_wide.png","x":-27,"y":-26,"flip":0}]}},{"id":"i_ghost_row","name":"Picture marks: three","kind":"tell","tell":true,"h":80,"x":{"w":54,"h":48,"layers":[{"f":"i_ghost_row.png","x":-27,"y":-22,"flip":1}]},"y":{"w":54,"h":48,"layers":[{"f":"i_ghost_row.png","x":-27,"y":-22,"flip":0}]}},{"id":"i_damp","name":"Damp from the cornice","kind":"tell","tell":true,"h":124,"x":{"w":72,"h":88,"layers":[{"f":"i_damp.png","x":-36,"y":-45,"flip":1}]},"y":{"w":72,"h":88,"layers":[{"f":"i_damp.png","x":-36,"y":-45,"flip":0}]}},{"id":"i_damp_run","name":"Damp: one long run","kind":"tell","tell":true,"h":120,"x":{"w":38,"h":84,"layers":[{"f":"i_damp_run.png","x":-19,"y":-40,"flip":1}]},"y":{"w":38,"h":84,"layers":[{"f":"i_damp_run.png","x":-19,"y":-40,"flip":0}]}},{"id":"i_chip1","name":"Chewed rail: a nibble","kind":"tell","tell":true,"h":40,"x":{"w":7,"h":6,"layers":[{"f":"i_chip1.png","x":-3,"y":-4,"flip":1}]},"y":{"w":7,"h":6,"layers":[{"f":"i_chip1.png","x":-3,"y":-4,"flip":0}]},"locked":true},{"id":"i_chip2","name":"Chewed rail: two nibbles","kind":"tell","tell":true,"h":40,"x":{"w":19,"h":12,"layers":[{"f":"i_chip2.png","x":-9,"y":-7,"flip":1}]},"y":{"w":19,"h":12,"layers":[{"f":"i_chip2.png","x":-9,"y":-7,"flip":0}]},"locked":true},{"id":"i_chip3","name":"Chewed rail: a chunk","kind":"tell","tell":true,"h":40,"x":{"w":16,"h":11,"layers":[{"f":"i_chip3.png","x":-8,"y":-6,"flip":1}]},"y":{"w":16,"h":11,"layers":[{"f":"i_chip3.png","x":-8,"y":-6,"flip":0}]},"locked":true},{"id":"i_crack","name":"Crack","kind":"tell","tell":true,"h":80,"x":{"w":27,"h":53,"layers":[{"f":"i_crack.png","x":-13,"y":-24,"flip":1}]},"y":{"w":27,"h":53,"layers":[{"f":"i_crack.png","x":-13,"y":-24,"flip":0}]}},{"id":"i_crack2","name":"Forking crack","kind":"tell","tell":true,"h":72,"x":{"w":19,"h":41,"layers":[{"f":"i_crack2.png","x":-9,"y":-20,"flip":1}]},"y":{"w":19,"h":41,"layers":[{"f":"i_crack2.png","x":-9,"y":-20,"flip":0}]}},{"id":"i_panel","name":"Loose dado panel","kind":"tell","tell":true,"h":24,"x":{"w":16,"h":42,"layers":[{"f":"i_panel.png","x":-8,"y":-22,"flip":1}]},"y":{"w":16,"h":42,"layers":[{"f":"i_panel.png","x":-8,"y":-22,"flip":0}]},"locked":true},{"id":"i_theatre","name":"Way to the Theatredrome","kind":"hotel","tell":true,"h":84,"x":{"w":100,"h":92,"layers":[{"f":"i_theatre_m.png","x":-50,"y":-45,"flip":1}]},"y":{"w":100,"h":92,"layers":[{"f":"i_theatre.png","x":-50,"y":-45,"flip":0}]}},{"id":"i_bar","name":"The Dirty Duck","kind":"hotel","tell":true,"h":84,"x":{"w":107,"h":95,"layers":[{"f":"i_bar_m.png","x":-53,"y":-47,"flip":1}]},"y":{"w":107,"h":95,"layers":[{"f":"i_bar.png","x":-53,"y":-47,"flip":0}]}},{"id":"i_guides","name":"Hotel Guides","kind":"hotel","tell":true,"h":84,"x":{"w":104,"h":94,"layers":[{"f":"i_guides_m.png","x":-52,"y":-46,"flip":1}]},"y":{"w":104,"h":94,"layers":[{"f":"i_guides.png","x":-52,"y":-46,"flip":0}]}},{"id":"i_poster","name":"Poster: beware","kind":"hotel","tell":true,"h":84,"x":{"w":85,"h":96,"layers":[{"f":"i_poster_m.png","x":-42,"y":-46,"flip":1}]},"y":{"w":85,"h":96,"layers":[{"f":"i_poster.png","x":-42,"y":-46,"flip":0}]}},{"id":"i_photo","name":"A photo of the hotel (.com)","kind":"hotel","tell":true,"h":84,"x":{"w":61,"h":102,"layers":[{"f":"i_photo.png","x":-30,"y":-50,"flip":1}]},"y":{"w":61,"h":102,"layers":[{"f":"i_photo.png","x":-30,"y":-50,"flip":0}]}},{"id":"i_photo_es","name":"A photo of the hotel (.es)","kind":"hotel","tell":true,"h":84,"x":{"w":61,"h":102,"layers":[{"f":"i_photo_es.png","x":-30,"y":-50,"flip":1}]},"y":{"w":61,"h":102,"layers":[{"f":"i_photo_es.png","x":-30,"y":-50,"flip":0}]}},{"id":"i_photo_br","name":"A photo of the hotel (.com.br)","kind":"hotel","tell":true,"h":84,"x":{"w":61,"h":102,"layers":[{"f":"i_photo_br.png","x":-30,"y":-50,"flip":1}]},"y":{"w":61,"h":102,"layers":[{"f":"i_photo_br.png","x":-30,"y":-50,"flip":0}]}},{"id":"i_freedoor","name":"Free Credits, bricked up","kind":"hotel","tell":true,"h":40,"x":{"w":69,"h":103,"layers":[{"f":"i_freedoor_m.png","x":-34,"y":-44,"flip":1}]},"y":{"w":69,"h":103,"layers":[{"f":"i_freedoor.png","x":-34,"y":-44,"flip":0}]},"locked":true},{"id":"i_staffdoor","name":"Staff door (a way out of staff rooms)","kind":"hotel","tell":true,"h":40,"x":{"w":39,"h":85,"layers":[{"f":"i_staffdoor.png","x":-19,"y":-34,"flip":1}]},"y":{"w":39,"h":85,"layers":[{"f":"i_staffdoor.png","x":-19,"y":-34,"flip":0}]},"locked":true},{"id":"i_fireexit","name":"Fire exit","kind":"hotel","tell":true,"h":48,"x":{"w":39,"h":103,"layers":[{"f":"i_fireexit_m.png","x":-19,"y":-44,"flip":1,"litF":"i_fireexit_lit_m.png"}]},"y":{"w":39,"h":103,"layers":[{"f":"i_fireexit.png","x":-19,"y":-44,"flip":0,"litF":"i_fireexit_lit.png"}]},"lit":{"colour":"#2ee07c","at":[4,16.5,78.5]},"locked":true},{"id":"i_ratcase","name":"A stuffed rat, in a case","kind":"hotel","tell":true,"h":80,"x":{"w":50,"h":55,"layers":[{"f":"i_ratcase.png","x":-25,"y":-27,"flip":1}]},"y":{"w":50,"h":55,"layers":[{"f":"i_ratcase.png","x":-25,"y":-27,"flip":0}]}},{"id":"i_window","name":"Window","kind":"window","tell":true,"h":64,"x":{"w":60,"h":159,"layers":[{"f":"i_window.png","x":-28,"y":-87,"flip":1}]},"y":{"w":60,"h":159,"layers":[{"f":"i_window.png","x":-32,"y":-87,"flip":0}]}},{"id":"i_leet_poster","name":"The Leet Show: poster","kind":"leet","tell":true,"h":96,"x":{"w":65,"h":123,"layers":[{"f":"i_leet_poster_m.png","x":-32,"y":-62,"flip":1}]},"y":{"w":65,"h":123,"layers":[{"f":"i_leet_poster.png","x":-32,"y":-62,"flip":0}]}},{"id":"i_leet_bill","name":"The Leet Show: wide bill","kind":"leet","tell":true,"h":96,"x":{"w":109,"h":118,"layers":[{"f":"i_leet_bill_m.png","x":-54,"y":-58,"flip":1}]},"y":{"w":109,"h":118,"layers":[{"f":"i_leet_bill.png","x":-54,"y":-58,"flip":0}]}},{"id":"i_bunting","name":"Christmas bunting","kind":"xmas","tell":true,"h":112,"x":{"w":73,"h":48,"layers":[{"f":"i_bunting.png","x":-36,"y":-25,"flip":1}]},"y":{"w":73,"h":48,"layers":[{"f":"i_bunting.png","x":-36,"y":-25,"flip":0}]},"xmas":true},{"id":"i_festoon","name":"Festoon lights (old)","kind":"xmas-old","tell":true,"h":120,"x":{"w":97,"h":53,"layers":[{"f":"i_festoon.png","x":-48,"y":-27,"flip":1}]},"y":{"w":97,"h":53,"layers":[{"f":"i_festoon.png","x":-48,"y":-27,"flip":0}]},"ax":96,"ay":117,"xmas":true,"bulbs":[[90,10.8125],[78,21.3125],[66,30.3125],[54,37.8125],[42,43.8125],[30,48.3125],[18,51.3125],[6,52.8125]]},{"id":"i_swag","name":"Garland","kind":"xmas-swag","tell":true,"h":132,"x":{"w":23,"h":19,"layers":[{"f":"i_swag.png","x":-15,"y":-9,"flip":1}]},"y":{"w":23,"h":19,"layers":[{"f":"i_swag.png","x":-7,"y":-9,"flip":0}]},"locked":true,"ax":15,"ay":133,"xmas":true},{"id":"i_wreath","name":"Wreath","kind":"xmas","tell":true,"h":92,"x":{"w":29,"h":44,"layers":[{"f":"i_wreath.png","x":-14,"y":-22,"flip":1}]},"y":{"w":29,"h":44,"layers":[{"f":"i_wreath.png","x":-14,"y":-22,"flip":0}]},"xmas":true},{"id":"i_stockings","name":"Stockings","kind":"xmas","tell":true,"h":88,"x":{"w":48,"h":48,"layers":[{"f":"i_stockings.png","x":-24,"y":-24,"flip":1}]},"y":{"w":48,"h":48,"layers":[{"f":"i_stockings.png","x":-24,"y":-24,"flip":0}]},"xmas":true},{"id":"i_holly","name":"Holly swag","kind":"xmas","tell":true,"h":120,"x":{"w":71,"h":43,"layers":[{"f":"i_holly.png","x":-35,"y":-20,"flip":1}]},"y":{"w":71,"h":43,"layers":[{"f":"i_holly.png","x":-35,"y":-20,"flip":0}]},"xmas":true},{"id":"i_canes","name":"Candy canes","kind":"xmas","tell":true,"h":96,"x":{"w":31,"h":42,"layers":[{"f":"i_canes.png","x":-15,"y":-20,"flip":1}]},"y":{"w":31,"h":42,"layers":[{"f":"i_canes.png","x":-15,"y":-20,"flip":0}]},"xmas":true},{"id":"i_garland","name":"Christmas garland (old)","kind":"xmas-old","tell":true,"h":96,"x":{"w":156,"h":85,"layers":[{"f":"i_garland.png","x":-78,"y":-40,"flip":1}]},"y":{"w":156,"h":85,"layers":[{"f":"i_garland.png","x":-78,"y":-40,"flip":0}]},"ax":151,"ay":94,"xmas":true,"spots":[[146,12],[133,18],[120,25],[107,31],[94,38],[81,44],[68,51],[55,57],[42,64],[29,70],[16,77],[3,83]]},{"id":"i_desk","name":"Lost Property desk","kind":"hotel","tell":true,"h":56,"x":{"w":117,"h":160,"layers":[{"f":"i_desk.png","x":-58,"y":-74,"flip":1}]},"y":{"w":117,"h":160,"layers":[{"f":"i_desk.png","x":-58,"y":-74,"flip":0}]},"locked":true,"snapAt":2.875},{"id":"i_lpsign","name":"Lost Property sign","kind":"hotel","tell":true,"h":100,"x":{"w":75,"h":82,"layers":[{"f":"i_lpsign_m.png","x":-72,"y":-112,"flip":1}]},"y":{"w":75,"h":82,"layers":[{"f":"i_lpsign.png","x":-2,"y":-112,"flip":0}]},"out":2},{"id":"i_custsign","name":"Custom sign","kind":"hotel","tell":true,"h":100,"x":{"w":60,"h":74,"layers":[{"f":"i_custsign_m.png","x":-57,"y":-112,"flip":1}]},"y":{"w":60,"h":74,"layers":[{"f":"i_custsign.png","x":-2,"y":-112,"flip":0}]},"out":2},{"id":"i_board","name":"Notice board","kind":"hotel","tell":true,"h":76,"x":{"w":43,"h":54,"layers":[{"f":"i_board.png","x":-21,"y":-28,"flip":1}]},"y":{"w":43,"h":54,"layers":[{"f":"i_board.png","x":-21,"y":-28,"flip":0}]}},{"id":"i_rathole","name":"Rat hole","kind":"tell","tell":true,"h":12,"x":{"w":11,"h":14,"layers":[{"f":"i_rathole.png","x":-5,"y":1,"flip":1}]},"y":{"w":11,"h":14,"layers":[{"f":"i_rathole.png","x":-5,"y":1,"flip":0}]},"locked":true},{"id":"g_banner_crimson","name":"EVENTS banner: crimson","kind":"gallery","tell":false,"h":104,"x":{"w":40,"h":115,"layers":[{"f":"g_banner_crimson_x.png","x":-22,"y":-52,"flip":0}]},"y":{"w":40,"h":116,"layers":[{"f":"g_banner_crimson_y.png","x":-19,"y":-51,"flip":0}]}},{"id":"g_banner_green","name":"EVENTS banner: bottle green","kind":"gallery","tell":false,"h":104,"x":{"w":40,"h":115,"layers":[{"f":"g_banner_green_x.png","x":-22,"y":-52,"flip":0}]},"y":{"w":40,"h":116,"layers":[{"f":"g_banner_green_y.png","x":-19,"y":-51,"flip":0}]}},{"id":"g_banner_navy","name":"EVENTS banner: navy","kind":"gallery","tell":false,"h":104,"x":{"w":40,"h":115,"layers":[{"f":"g_banner_navy_x.png","x":-22,"y":-52,"flip":0}]},"y":{"w":40,"h":116,"layers":[{"f":"g_banner_navy_y.png","x":-19,"y":-51,"flip":0}]}},{"id":"g_banner_gold","name":"EVENTS banner: gold","kind":"gallery","tell":false,"h":104,"x":{"w":40,"h":115,"layers":[{"f":"g_banner_gold_x.png","x":-22,"y":-52,"flip":0}]},"y":{"w":40,"h":116,"layers":[{"f":"g_banner_gold_y.png","x":-19,"y":-51,"flip":0}]}},{"id":"g_banner_black","name":"EVENTS banner: black","kind":"gallery","tell":false,"h":104,"x":{"w":40,"h":115,"layers":[{"f":"g_banner_black_x.png","x":-22,"y":-52,"flip":0}]},"y":{"w":40,"h":116,"layers":[{"f":"g_banner_black_y.png","x":-19,"y":-51,"flip":0}]}},{"id":"g_banner_plum","name":"EVENTS banner: plum","kind":"gallery","tell":false,"h":104,"x":{"w":40,"h":115,"layers":[{"f":"g_banner_plum_x.png","x":-22,"y":-52,"flip":0}]},"y":{"w":40,"h":116,"layers":[{"f":"g_banner_plum_y.png","x":-19,"y":-51,"flip":0}]}},{"id":"g_banner_teal","name":"EVENTS banner: teal","kind":"gallery","tell":false,"h":104,"x":{"w":40,"h":115,"layers":[{"f":"g_banner_teal_x.png","x":-22,"y":-52,"flip":0}]},"y":{"w":40,"h":116,"layers":[{"f":"g_banner_teal_y.png","x":-19,"y":-51,"flip":0}]}},{"id":"g_banner_cream","name":"EVENTS banner: cream","kind":"gallery","tell":false,"h":104,"x":{"w":40,"h":115,"layers":[{"f":"g_banner_cream_x.png","x":-22,"y":-52,"flip":0}]},"y":{"w":40,"h":116,"layers":[{"f":"g_banner_cream_y.png","x":-19,"y":-51,"flip":0}]}},{"id":"g_frame_gilt_S","name":"Gilt frame, small","kind":"gallery","tell":false,"h":80,"x":{"w":51,"h":60,"layers":[{"f":"g_frame_gilt_S_x.png","x":-25,"y":-29,"flip":0}]},"y":{"w":51,"h":60,"layers":[{"f":"g_frame_gilt_S_y.png","x":-25,"y":-29,"flip":0}]},"frame":{"style":"gilt","size":"S","pw":36,"ph":20,"pad":6}},{"id":"g_frame_gilt_M","name":"Gilt frame, medium","kind":"gallery","tell":false,"h":80,"x":{"w":63,"h":72,"layers":[{"f":"g_frame_gilt_M_x.png","x":-31,"y":-35,"flip":0}]},"y":{"w":63,"h":72,"layers":[{"f":"g_frame_gilt_M_y.png","x":-31,"y":-35,"flip":0}]},"frame":{"style":"gilt","size":"M","pw":48,"ph":26,"pad":6}},{"id":"g_frame_gilt_L","name":"Gilt frame, large","kind":"gallery","tell":false,"h":80,"x":{"w":79,"h":88,"layers":[{"f":"g_frame_gilt_L_x.png","x":-39,"y":-43,"flip":0}]},"y":{"w":79,"h":88,"layers":[{"f":"g_frame_gilt_L_y.png","x":-39,"y":-43,"flip":0}]},"frame":{"style":"gilt","size":"L","pw":64,"ph":34,"pad":6}},{"id":"g_frame_modern_S","name":"Modern frame, small","kind":"gallery","tell":false,"h":80,"x":{"w":51,"h":60,"layers":[{"f":"g_frame_modern_S_x.png","x":-25,"y":-29,"flip":0}]},"y":{"w":51,"h":60,"layers":[{"f":"g_frame_modern_S_y.png","x":-25,"y":-29,"flip":0}]},"frame":{"style":"modern","size":"S","pw":36,"ph":20,"pad":6}},{"id":"g_frame_modern_M","name":"Modern frame, medium","kind":"gallery","tell":false,"h":80,"x":{"w":63,"h":72,"layers":[{"f":"g_frame_modern_M_x.png","x":-31,"y":-35,"flip":0}]},"y":{"w":63,"h":72,"layers":[{"f":"g_frame_modern_M_y.png","x":-31,"y":-35,"flip":0}]},"frame":{"style":"modern","size":"M","pw":48,"ph":26,"pad":6}},{"id":"g_frame_modern_L","name":"Modern frame, large","kind":"gallery","tell":false,"h":80,"x":{"w":79,"h":88,"layers":[{"f":"g_frame_modern_L_x.png","x":-39,"y":-43,"flip":0}]},"y":{"w":79,"h":88,"layers":[{"f":"g_frame_modern_L_y.png","x":-39,"y":-43,"flip":0}]},"frame":{"style":"modern","size":"L","pw":64,"ph":34,"pad":6}},{"id":"g_frame_walnut_S","name":"Walnut frame, small","kind":"gallery","tell":false,"h":80,"x":{"w":49,"h":57,"layers":[{"f":"g_frame_walnut_S_x.png","x":-24,"y":-27,"flip":0}]},"y":{"w":49,"h":57,"layers":[{"f":"g_frame_walnut_S_y.png","x":-24,"y":-27,"flip":0}]},"frame":{"style":"walnut","size":"S","pw":36,"ph":20,"pad":5}},{"id":"g_frame_walnut_M","name":"Walnut frame, medium","kind":"gallery","tell":false,"h":80,"x":{"w":61,"h":69,"layers":[{"f":"g_frame_walnut_M_x.png","x":-30,"y":-33,"flip":0}]},"y":{"w":61,"h":69,"layers":[{"f":"g_frame_walnut_M_y.png","x":-30,"y":-33,"flip":0}]},"frame":{"style":"walnut","size":"M","pw":48,"ph":26,"pad":5}},{"id":"g_frame_walnut_L","name":"Walnut frame, large","kind":"gallery","tell":false,"h":80,"x":{"w":77,"h":85,"layers":[{"f":"g_frame_walnut_L_x.png","x":-38,"y":-41,"flip":0}]},"y":{"w":77,"h":85,"layers":[{"f":"g_frame_walnut_L_y.png","x":-38,"y":-41,"flip":0}]},"frame":{"style":"walnut","size":"L","pw":64,"ph":34,"pad":5}},{"id":"g_piclight","name":"Picture light","kind":"gallery","tell":false,"h":116,"x":{"w":42,"h":26,"layers":[{"f":"g_piclight_x.png","x":-21,"y":-19,"flip":0,"litF":"g_piclight_x_lit.png"}]},"y":{"w":42,"h":26,"layers":[{"f":"g_piclight_y.png","x":-21,"y":-19,"flip":0,"litF":"g_piclight_y_lit.png"}]},"lit":{"colour":"#ffe4a0","at":[0,0,110]}},{"id":"g_eggsconce","name":"Egg wall light","kind":"gallery","tell":false,"h":78,"x":{"w":18,"h":21,"layers":[{"f":"g_eggsconce_x.png","x":-9,"y":-12,"flip":0,"litF":"g_eggsconce_x_lit.png"}]},"y":{"w":18,"h":21,"layers":[{"f":"g_eggsconce_y.png","x":-9,"y":-11,"flip":0,"litF":"g_eggsconce_y_lit.png"}]},"lit":{"colour":"#ffd9a0","at":[0,0,78]}},{"id":"i_scrawl","name":"Scribble (your words)","kind":"scrawl","tell":true,"h":64,"x":{"w":74,"h":43,"layers":[{"f":"i_scrawl_x.png","x":-37,"y":-24,"flip":0}]},"y":{"w":75,"h":39,"layers":[{"f":"i_scrawl_y.png","x":-37,"y":-17,"flip":0}]}}], F = {"rarecase":{"f":"i_rarecase.png","ox":28,"oy":59,"w":56,"h":85,"opts":{"CF_10_coin_gold":{"f":"i_rc_CF_10_coin_gold.png","name":"Golden Habloon"},"CF_1_coin_bronze":{"f":"i_rc_CF_1_coin_bronze.png","name":"Bronze Habloon"},"CF_5_coin_silver":{"f":"i_rc_CF_5_coin_silver.png","name":"Silver Habloon"},"balloon_air":{"f":"i_rc_balloon_air.png","name":""},"balloon_scraps":{"f":"i_rc_balloon_scraps.png","name":""},"balloon_skin":{"f":"i_rc_balloon_skin.png","name":""},"build_prize1":{"f":"i_rc_build_prize1.png","name":"Gold Hammer Trophy"},"build_prize2":{"f":"i_rc_build_prize2.png","name":"Silver Hammer Trophy"},"build_prize3":{"f":"i_rc_build_prize3.png","name":"Bronze Hammer Trophy"},"capsule_bronze":{"f":"i_rc_capsule_bronze.png","name":"Prototype Capsule (Bronze)"},"capsule_silver":{"f":"i_rc_capsule_silver.png","name":"Prototype Capsule (Silver)"},"dark_deepgrove_cyclops":{"f":"i_rc_dark_deepgrove_cyclops.png","name":""},"dark_deepgrove_duck":{"f":"i_rc_dark_deepgrove_duck.png","name":""},"dark_deepgrove_mushroom_pot":{"f":"i_rc_dark_deepgrove_mushroom_pot.png","name":"Dark Potted Mushroom"},"dark_floordimmer":{"f":"i_rc_dark_floordimmer.png","name":"Launch Day Floor Mood Light"},"davehologram":{"f":"i_rc_davehologram.png","name":"Holodave"},"deadduck":{"f":"i_rc_deadduck.png","name":"Dead Duck"},"deadduck2":{"f":"i_rc_deadduck2.png","name":"Dead Duck 2"},"deadduck3":{"f":"i_rc_deadduck3.png","name":"Dead Duck 3"},"deepgrove_cyclops":{"f":"i_rc_deepgrove_cyclops.png","name":""},"deepgrove_duck":{"f":"i_rc_deepgrove_duck.png","name":""},"deepgrove_mushroom_pot":{"f":"i_rc_deepgrove_mushroom_pot.png","name":"Potted Mushroom"},"divider_silo1":{"f":"i_rc_divider_silo1.png","name":"Corner Shelf"},"drinks":{"f":"i_rc_drinks.png","name":"Empty Cans"},"duck":{"f":"i_rc_duck.png","name":"Rubber Duck"},"duck_devil":{"f":"i_rc_duck_devil.png","name":"Devil Duck"},"duck_pirate_blk":{"f":"i_rc_duck_pirate_blk.png","name":"Black Pirate Duck"},"duck_pirate_blu":{"f":"i_rc_duck_pirate_blu.png","name":"Blue Pirate Duck"},"duck_pirate_grn":{"f":"i_rc_duck_pirate_grn.png","name":"Green Pirate Duck"},"duck_pirate_purp":{"f":"i_rc_duck_pirate_purp.png","name":"Purple Pirate Duck"},"duck_pirate_red":{"f":"i_rc_duck_pirate_red.png","name":"Red Pirate Duck"},"duck_straw":{"f":"i_rc_duck_straw.png","name":""},"duck_witch":{"f":"i_rc_duck_witch.png","name":"Mage Duck"},"earthen_deepgrove_cyclops":{"f":"i_rc_earthen_deepgrove_cyclops.png","name":""},"earthen_deepgrove_duck":{"f":"i_rc_earthen_deepgrove_duck.png","name":""},"earthen_deepgrove_mushroom_pot":{"f":"i_rc_earthen_deepgrove_mushroom_pot.png","name":"Earthen Potted Mushroom"},"easterduck":{"f":"i_rc_easterduck.png","name":"Wannabe bunny"},"fall_duck":{"f":"i_rc_fall_duck.png","name":"Pumpkin Duck"},"farm_l_sprinkler":{"f":"i_rc_farm_l_sprinkler.png","name":""},"farm_sprinkler":{"f":"i_rc_farm_sprinkler.png","name":""},"ff_c25_clover":{"f":"i_rc_ff_c25_clover.png","name":"Four Leaf Clover"},"ff_c25_durector":{"f":"i_rc_ff_c25_durector.png","name":"Duck Director"},"ff_c25_luckyduck":{"f":"i_rc_ff_c25_luckyduck.png","name":"Leprechaun Duck"},"floordimmer":{"f":"i_rc_floordimmer.png","name":"Floor Mood Light"},"genieduck":{"f":"i_rc_genieduck.png","name":""},"glukko_bottles":{"f":"i_rc_glukko_bottles.png","name":""},"glukko_bowl1":{"f":"i_rc_glukko_bowl1.png","name":""},"glukko_duck":{"f":"i_rc_glukko_duck.png","name":""},"glukko_jar":{"f":"i_rc_glukko_jar.png","name":""},"glukko_lamp":{"f":"i_rc_glukko_lamp.png","name":""},"glukko_petmush":{"f":"i_rc_glukko_petmush.png","name":""},"glukko_sardine":{"f":"i_rc_glukko_sardine.png","name":""},"hologram":{"f":"i_rc_hologram.png","name":"Holopod"},"hotduck":{"f":"i_rc_hotduck.png","name":"Hot Duck"},"house2":{"f":"i_rc_house2.png","name":"Gingerbread House"},"hween08_defibs":{"f":"i_rc_hween08_defibs.png","name":""},"hween08_defibs2":{"f":"i_rc_hween08_defibs2.png","name":""},"joulutahti":{"f":"i_rc_joulutahti.png","name":"Poinsetta"},"jp_tray1":{"f":"i_rc_jp_tray1.png","name":"Sushi Maguro"},"jp_tray2":{"f":"i_rc_jp_tray2.png","name":"Sushi Ika"},"jp_tray3":{"f":"i_rc_jp_tray3.png","name":"Sushi Ikura"},"jp_tray4":{"f":"i_rc_jp_tray4.png","name":"Sushi Uni"},"jp_tray5":{"f":"i_rc_jp_tray5.png","name":"Sushi Tamago"},"jp_tray6":{"f":"i_rc_jp_tray6.png","name":"Sushi Kohada"},"mushroom_basket":{"f":"i_rc_mushroom_basket.png","name":"Mushroom Basket"},"mushroom_blue_duck":{"f":"i_rc_mushroom_blue_duck.png","name":"Blue Mushroom Duck"},"mushroom_duck":{"f":"i_rc_mushroom_duck.png","name":"Mushroom Duck"},"mushroom_yellow_duck":{"f":"i_rc_mushroom_yellow_duck.png","name":"Yellow Mushroom Duck"},"obsidian_deepgrove_cyclops":{"f":"i_rc_obsidian_deepgrove_cyclops.png","name":""},"obsidian_deepgrove_duck":{"f":"i_rc_obsidian_deepgrove_duck.png","name":""},"obsidian_deepgrove_mushroom_pot":{"f":"i_rc_obsidian_deepgrove_mushroom_pot.png","name":"Obsidian Potted Mushroom"},"pirate_bottle_1":{"f":"i_rc_pirate_bottle_1.png","name":"Glass Bottle 1"},"pirate_bottle_10":{"f":"i_rc_pirate_bottle_10.png","name":"Glass Bottle 10"},"pirate_bottle_2":{"f":"i_rc_pirate_bottle_2.png","name":"Glass Bottle 2"},"pirate_bottle_3":{"f":"i_rc_pirate_bottle_3.png","name":"Glass Bottle 3"},"pirate_bottle_4":{"f":"i_rc_pirate_bottle_4.png","name":"Glass Bottle 4"},"pirate_bottle_5":{"f":"i_rc_pirate_bottle_5.png","name":"Glass Bottle 5"},"pirate_bottle_6":{"f":"i_rc_pirate_bottle_6.png","name":"Glass Bottle 6"},"pirate_bottle_7":{"f":"i_rc_pirate_bottle_7.png","name":"Glass Bottle 7"},"pirate_bottle_8":{"f":"i_rc_pirate_bottle_8.png","name":"Glass Bottle 8"},"pirate_bottle_9":{"f":"i_rc_pirate_bottle_9.png","name":"Glass Bottle 9"},"prize1":{"f":"i_rc_prize1.png","name":"Gold Trophy"},"prize2":{"f":"i_rc_prize2.png","name":"Silver Trophy"},"prize3":{"f":"i_rc_prize3.png","name":"Bronze Trophy"},"pumpcandle":{"f":"i_rc_pumpcandle.png","name":"Pumpkin Candle Holder"},"qt_sum11_petfood":{"f":"i_rc_qt_sum11_petfood.png","name":"Catch of the Day"},"qt_sum11_shell2":{"f":"i_rc_qt_sum11_shell2.png","name":"Star Fish"},"qt_val11_holoduck":{"f":"i_rc_qt_val11_holoduck.png","name":"Holo-Duck"},"rcandle":{"f":"i_rc_rcandle.png","name":"Red Candle"},"redhologram":{"f":"i_rc_redhologram.png","name":"Holo-girl"},"reinduck":{"f":"i_rc_reinduck.png","name":"Reindeer Duck"},"sheji_divider":{"f":"i_rc_sheji_divider.png","name":"Sheji Divider"},"skullcandle":{"f":"i_rc_skullcandle.png","name":"Skull Candle Holder"},"small_xmastree":{"f":"i_rc_small_xmastree.png","name":"Small Christmas Tree"},"song_disk":{"f":"i_rc_song_disk.png","name":"Traxdisc"},"steam_duck":{"f":"i_rc_steam_duck.png","name":"Steam Powered Duck"},"streetduck":{"f":"i_rc_streetduck.png","name":"Faction Duck"},"sunsetcafe_c20_duck":{"f":"i_rc_sunsetcafe_c20_duck.png","name":"Summer Funk Duck"},"sushiduck1":{"f":"i_rc_sushiduck1.png","name":""},"sushiduck2":{"f":"i_rc_sushiduck2.png","name":""},"sushiduck3":{"f":"i_rc_sushiduck3.png","name":""},"toby_grave_fire":{"f":"i_rc_toby_grave_fire.png","name":""},"toby_mode_lever":{"f":"i_rc_toby_mode_lever.png","name":"Mode Lever"},"triplecandle":{"f":"i_rc_triplecandle.png","name":"Electric Candles"},"urban_wpost":{"f":"i_rc_urban_wpost.png","name":"Fire Hydrant"},"valeduck":{"f":"i_rc_valeduck.png","name":"Valentine's Duck"},"verdigris_deepgrove_cyclops":{"f":"i_rc_verdigris_deepgrove_cyclops.png","name":""},"verdigris_deepgrove_duck":{"f":"i_rc_verdigris_deepgrove_duck.png","name":""},"verdigris_deepgrove_mushroom_pot":{"f":"i_rc_verdigris_deepgrove_mushroom_pot.png","name":"Verdigris Potted Mushroom"},"wcandle":{"f":"i_rc_wcandle.png","name":"White Candle"},"wrapped_duck":{"f":"i_rc_wrapped_duck.png","name":"Funky Gift"},"xmasduck":{"f":"i_rc_xmasduck.png","name":"Christmas Rubber Duck"}},"rare0":"capsule_silver"},"trophy":{"f":"i_trophy.png","ox":42,"oy":72,"w":60,"h":98},"mark_scuff":{"f":"i_mark_scuff.png","ox":10,"oy":14,"w":20,"h":29},"mark_tile":{"f":"i_mark_tile.png","ox":14,"oy":5,"w":29,"h":10},"xmastree":{"f":"i_xmastree.png","ox":18,"oy":65,"w":36,"h":68},"bigtree":{"f":"i_bigtree.png","lights":"i_bigtree_lights.png","ox":115,"oy":315,"w":239,"h":372,"bulbs":[[112,355,255,52,40],[97,361,255,110,170],[85,362,70,140,255],[73,357,70,200,90],[69,345,255,214,70],[54,354,255,150,30],[41,354,255,52,40],[37,342,255,110,170],[24,337,70,140,255],[26,323,70,200,90],[14,318,255,214,70],[22,309,255,150,30],[20,296,255,52,40],[4,296,255,110,170],[2,284,70,140,255],[12,274,70,200,90],[25,253,255,214,70],[214,250,255,150,30],[221,259,255,52,40],[208,263,255,110,170],[221,271,70,140,255],[232,279,70,200,90],[228,290,255,214,70],[220,299,255,150,30],[210,306,255,52,40],[200,311,255,110,170],[189,315,70,140,255],[177,319,70,200,90],[163,321,255,214,70],[149,323,255,150,30],[138,323,255,52,40],[127,323,255,110,170],[116,323,70,140,255],[105,322,70,200,90],[94,320,255,214,70],[80,317,255,150,30],[67,313,255,52,40],[54,309,255,110,170],[43,303,70,140,255],[32,297,70,200,90],[12,259,255,214,70],[8,247,255,150,30],[12,236,255,52,40],[24,227,255,110,170],[37,223,70,140,255],[38,212,70,200,90],[179,198,255,214,70],[189,206,255,150,30],[201,209,255,52,40],[203,220,255,110,170],[214,226,70,140,255],[214,238,70,200,90],[198,255,255,214,70],[188,260,255,150,30],[176,264,255,52,40],[163,267,255,110,170],[151,269,70,140,255],[139,270,70,200,90],[127,270,255,214,70],[114,269,255,150,30],[102,267,255,52,40],[89,265,255,110,170],[78,262,70,140,255],[67,258,70,200,90],[57,253,255,214,70],[46,247,255,150,30],[37,239,255,52,40],[44,200,255,110,170],[36,192,70,140,255],[43,183,70,200,90],[54,177,255,214,70],[178,165,255,150,30],[180,176,255,52,40],[191,189,255,110,170],[165,211,70,140,255],[154,213,70,200,90],[142,214,255,214,70],[130,214,255,150,30],[117,214,255,52,40],[105,212,255,110,170],[93,209,70,140,255],[82,205,70,200,90],[70,200,255,214,70],[60,193,255,150,30],[53,163,255,52,40],[59,151,255,110,170],[79,146,70,140,255],[57,140,70,200,90],[68,134,255,214,70],[152,128,255,150,30],[169,130,255,52,40],[174,140,255,110,170],[169,150,70,140,255],[159,155,70,200,90],[147,157,255,214,70],[135,158,255,150,30],[123,158,255,52,40],[112,156,255,110,170],[101,154,70,140,255],[90,150,70,200,90],[74,117,255,214,70],[72,104,255,150,30],[145,86,255,52,40],[153,94,255,110,170],[144,101,70,140,255],[133,102,70,200,90],[122,101,255,214,70],[111,99,255,150,30],[101,94,255,52,40],[92,87,255,110,170],[89,76,70,140,255],[94,66,70,200,90],[132,48,255,214,70],[121,47,255,150,30],[112,40,255,52,40],[108,29,255,110,170],[214,288,255,52,40],[13,286,255,110,170],[183,234,70,140,255],[20,268,255,110,170],[215,315,70,140,255],[203,322,70,200,90],[192,326,255,214,70],[179,330,255,150,30],[166,333,255,52,40],[155,334,255,110,170],[144,335,70,140,255],[133,335,70,200,90],[121,335,255,214,70],[110,334,255,150,30],[98,333,255,52,40],[87,331,255,110,170],[76,328,70,140,255],[63,324,70,200,90],[50,319,255,214,70],[38,314,255,150,30],[33,262,255,52,40],[198,268,255,110,170],[187,273,70,140,255],[174,277,70,200,90],[163,279,255,214,70],[150,281,255,150,30],[138,282,255,52,40],[125,282,255,110,170],[112,281,70,140,255],[99,279,70,200,90],[86,276,255,214,70],[74,273,255,150,30],[63,269,255,52,40],[53,264,255,110,170],[42,257,70,140,255],[25,239,70,200,90],[185,216,255,214,70],[174,220,255,150,30],[161,224,255,52,40],[149,226,255,110,170],[137,227,70,140,255],[126,227,70,200,90],[113,226,255,214,70],[100,223,255,150,30],[88,220,255,52,40],[76,216,255,110,170],[66,211,70,140,255],[55,204,70,200,90],[164,166,255,214,70],[152,169,255,150,30],[141,171,255,52,40],[130,171,255,110,170],[118,170,70,140,255],[106,168,70,200,90],[95,165,255,214,70],[84,160,255,150,30],[62,124,255,52,40],[154,107,255,110,170],[145,114,70,140,255],[134,115,70,200,90],[122,114,255,214,70],[111,112,255,150,30],[100,107,255,52,40],[90,100,255,110,170],[83,91,70,140,255],[137,59,70,200,90],[126,60,255,214,70],[115,56,255,150,30],[236,297,255,214,70],[142,301,255,150,30],[28,209,255,52,40],[71,158,255,110,170],[102,50,70,140,255],[102,39,70,200,90],[206,332,70,140,255],[195,337,70,200,90],[182,341,255,214,70],[160,344,255,150,30],[146,346,255,52,40],[134,347,255,110,170],[122,347,70,140,255],[99,345,70,200,90],[87,343,255,214,70],[52,332,255,150,30],[40,327,255,52,40],[208,275,255,110,170],[198,281,70,140,255],[185,286,70,200,90],[174,289,255,214,70],[162,291,255,150,30],[149,293,255,52,40],[122,293,255,110,170],[109,292,70,140,255],[96,290,70,200,90],[83,288,255,214,70],[70,284,255,150,30],[59,280,255,52,40],[48,274,255,110,170],[167,235,70,140,255],[155,238,70,200,90],[144,239,255,214,70],[133,239,255,150,30],[122,239,255,52,40],[111,238,255,110,170],[100,236,70,140,255],[89,233,70,200,90],[77,229,255,214,70],[65,224,255,150,30],[54,217,255,52,40],[164,179,255,110,170],[153,182,70,140,255],[142,183,70,200,90],[129,183,255,214,70],[117,182,255,150,30],[106,181,255,52,40],[94,177,255,110,170],[83,173,70,140,255],[135,127,70,200,90],[124,127,255,214,70],[112,125,255,150,30],[101,121,255,52,40],[91,116,255,110,170],[82,108,70,140,255],[129,72,70,200,90],[118,69,255,214,70],[108,64,255,150,30],[118,26,255,52,40],[174,348,255,150,30],[73,174,255,52,40],[64,167,255,110,170],[164,115,70,140,255],[142,71,70,200,90],[190,349,70,140,255],[151,356,70,200,90],[139,357,255,214,70],[128,357,255,150,30],[199,293,255,52,40],[188,297,255,110,170],[177,300,70,140,255],[165,303,70,200,90],[151,305,255,214,70],[127,306,255,150,30],[113,305,255,52,40],[99,303,255,110,170],[86,301,70,140,255],[73,297,70,200,90],[60,293,255,214,70],[49,288,255,150,30],[39,282,255,52,40],[29,274,255,110,170],[180,187,70,140,255],[195,237,70,200,90],[173,246,255,214,70],[160,249,255,150,30],[149,251,255,52,40],[138,251,255,110,170],[126,251,70,140,255],[114,250,70,200,90],[103,249,255,214,70],[91,247,255,150,30],[78,243,255,52,40],[66,238,255,110,170],[55,232,70,140,255],[168,191,70,200,90],[157,194,255,214,70],[146,195,255,150,30],[133,196,255,52,40],[122,195,255,110,170],[111,194,70,140,255],[100,192,70,200,90],[89,189,255,214,70],[78,184,255,150,30],[147,138,255,52,40],[136,140,255,110,170],[125,139,70,140,255],[114,138,70,200,90],[103,135,255,214,70],[93,130,255,150,30],[83,124,255,52,40],[125,83,255,110,170],[114,81,70,140,255],[104,75,70,200,90],[122,36,255,214,70],[140,311,70,200,90],[44,230,255,214,70],[158,142,255,150,30],[22,282,255,214,70],[202,245,255,150,30]]},"xmasfir":{"f":"i_xmasfir.png","lights":"i_xmasfir_lights.png","ox":25,"oy":79,"w":49,"h":89,"bulbs":[[24,84,255,52,40],[13,83,255,110,170],[3,78,70,140,255],[6,67,70,200,90],[45,57,255,214,70],[44,68,255,150,30],[36,76,255,52,40],[32,67,255,110,170],[21,67,70,140,255],[4,53,70,200,90],[42,45,255,214,70],[27,57,255,150,30],[16,55,255,52,40],[32,47,255,110,170],[21,46,70,140,255],[12,39,70,200,90],[35,31,255,214,70],[25,36,255,150,30],[16,29,255,52,40],[28,19,255,110,170]]},"xmasfir2":{"f":"i_xmasfir2.png","lights":"i_xmasfir2_lights.png","ox":40,"oy":111,"w":78,"h":129,"bulbs":[[39,116,255,52,40],[29,123,255,110,170],[23,113,70,140,255],[12,113,70,200,90],[1,108,255,214,70],[7,98,255,150,30],[11,87,255,52,40],[75,85,255,110,170],[72,96,70,140,255],[67,107,70,200,90],[56,109,255,214,70],[62,69,255,150,30],[71,76,255,52,40],[62,92,255,110,170],[51,94,70,140,255],[40,94,70,200,90],[29,93,255,214,70],[61,59,255,150,30],[46,78,255,52,40],[35,77,255,110,170],[24,74,70,140,255],[16,66,70,200,90],[19,55,255,214,70],[44,62,255,150,30],[33,60,255,52,40],[25,43,255,110,170],[53,38,70,140,255],[44,45,70,200,90],[44,28,255,214,70],[13,76,70,200,90],[55,51,255,214,70],[57,81,70,200,90],[34,47,255,214,70],[38,20,255,150,30],[32,33,255,214,70],[45,103,255,110,170],[34,102,70,140,255],[55,119,255,110,170],[22,101,70,140,255],[20,83,70,200,90],[67,117,70,140,255]]},"xmasfir4":{"f":"i_xmasfir4.png","lights":"i_xmasfir4_lights.png","ox":51,"oy":147,"w":100,"h":170,"bulbs":[[49,162,255,52,40],[37,158,255,110,170],[24,157,70,140,255],[12,155,70,200,90],[6,145,255,214,70],[4,134,255,150,30],[6,123,255,52,40],[16,118,255,110,170],[86,107,70,140,255],[91,117,70,200,90],[98,127,255,214,70],[94,138,255,150,30],[83,143,255,52,40],[71,145,255,110,170],[60,146,70,140,255],[48,146,70,200,90],[37,144,255,214,70],[26,141,255,150,30],[16,136,255,52,40],[10,108,255,110,170],[24,99,70,140,255],[78,92,70,200,90],[71,123,255,214,70],[59,124,255,150,30],[48,123,255,52,40],[37,121,255,110,170],[26,117,70,140,255],[17,89,70,200,90],[79,77,255,214,70],[88,84,255,150,30],[72,100,255,52,40],[61,101,255,110,170],[50,101,70,140,255],[39,99,70,200,90],[23,75,255,214,70],[28,65,255,150,30],[69,60,255,52,40],[65,78,255,110,170],[54,78,70,140,255],[43,76,70,200,90],[35,49,255,214,70],[64,48,255,150,30],[55,55,255,52,40],[59,31,255,110,170],[48,29,70,140,255],[40,38,255,110,170],[85,127,255,214,70],[33,79,255,150,30],[45,60,255,52,40],[83,153,255,150,30],[72,155,255,52,40],[61,156,255,110,170],[16,146,70,140,255],[72,133,70,200,90],[61,134,255,214,70],[50,134,255,150,30],[39,132,255,52,40],[28,129,255,110,170],[69,111,70,140,255],[58,112,70,200,90],[47,111,255,214,70],[61,88,255,150,30],[50,88,255,52,40],[54,65,255,110,170],[50,41,70,140,255],[55,21,70,200,90],[36,111,70,140,255],[73,69,255,150,30],[81,118,255,214,70],[10,98,255,150,30]]},"arcade_ff":{"f":"i_arcade_ff.png","ox":14,"oy":44,"w":33,"h":57},"arcade_pura":{"f":"i_arcade_pura.png","ox":14,"oy":44,"w":33,"h":57},"arcade_guess":{"f":"i_arcade_guess.png","ox":14,"oy":44,"w":33,"h":57},"arcade_odd":{"f":"i_arcade_odd.png","ox":14,"oy":44,"w":33,"h":57},"arcade_scout":{"f":"i_arcade_scout.png","ox":14,"oy":44,"w":33,"h":57},"arcade_quiz":{"f":"i_arcade_quiz.png","ox":14,"oy":44,"w":33,"h":57},"gift1":{"f":"i_gift1.png","ox":12,"oy":22,"w":24,"h":26},"gift2":{"f":"i_gift2.png","ox":12,"oy":22,"w":24,"h":26},"gift3":{"f":"i_gift3.png","ox":12,"oy":22,"w":24,"h":26},"gift4":{"f":"i_gift4.png","ox":12,"oy":22,"w":24,"h":26},"gift5":{"f":"i_gift5.png","ox":16,"oy":29,"w":33,"h":33},"gift6":{"f":"i_gift6.png","ox":16,"oy":29,"w":33,"h":33},"gift7":{"f":"i_gift7.png","ox":16,"oy":29,"w":33,"h":33},"gift8":{"f":"i_gift8.png","ox":16,"oy":29,"w":33,"h":33},"gift9":{"f":"i_gift9.png","ox":16,"oy":29,"w":33,"h":33},"gift10":{"f":"i_gift10.png","ox":16,"oy":29,"w":33,"h":33},"gift11":{"f":"i_gift11.png","ox":16,"oy":29,"w":33,"h":33},"plant_palm":{"f":"i_plant_palm.png","ox":22,"oy":73,"w":44,"h":77},"plant_orange":{"f":"i_plant_orange.png","ox":12,"oy":46,"w":25,"h":50},"plant_bonsai":{"f":"i_plant_bonsai.png","ox":16,"oy":30,"w":33,"h":34},"plant_roses":{"f":"i_plant_roses.png","ox":8,"oy":34,"w":17,"h":38},"plant_cactus":{"f":"i_plant_cactus.png","ox":12,"oy":50,"w":25,"h":54},"plant_bay":{"f":"i_plant_bay.png","ox":24,"oy":62,"w":49,"h":66},"plant_sunflower":{"f":"i_plant_sunflower.png","ox":9,"oy":44,"w":18,"h":48},"barstool":{"f":"i_barstool.png","ox":9,"oy":19,"w":18,"h":27},"leetstand":{"f":"i_leetstand.png","ox":13,"oy":104,"w":74,"h":142},"leetstand_r":{"f":"i_leetstand_r.png","ox":61,"oy":104,"w":74,"h":142},"leetstand2":{"f":"i_leetstand2.png","ox":17,"oy":104,"w":49,"h":126},"leetstand2_r":{"f":"i_leetstand2_r.png","ox":32,"oy":104,"w":49,"h":126},"xmaslantern":{"f":"i_xmaslantern.png","ox":11,"oy":16,"w":23,"h":20},"xmassmalltree":{"f":"i_xmassmalltree.png","ox":7,"oy":24,"w":15,"h":28},"xmasdrinks":{"f":"i_xmasdrinks.png","ox":11,"oy":15,"w":22,"h":19},"xmasduck":{"f":"i_xmasduck.png","ox":6,"oy":11,"w":12,"h":15},"snowman":{"f":"i_snowman.png","ox":10,"oy":44,"w":21,"h":49},"tablelampArt":{"f":"i_tablelamp.png","ox":7,"oy":19,"w":15,"h":24},"bookdoor":{"f":"i_bookdoor.png","ox":74,"oy":83,"w":170,"h":179},"gh_plinth_marble":{"f":"g_gh_plinth_marble.png","ox":17,"oy":39,"w":35,"h":53,"name":"Marble plinth","optLabel":"On it","rare0":"none","opts":{"none":{"name":"Nothing","f":"g_gh_plinth_marble.png"},"meiping":{"name":"Blue-and-white vase","f":"g_gh_plinth_marble_meiping.png","ox":17,"oy":62,"w":35,"h":76},"amphora":{"name":"Amphora","f":"g_gh_plinth_marble_amphora.png","ox":17,"oy":61,"w":35,"h":75},"celadon":{"name":"Celadon vase","f":"g_gh_plinth_marble_celadon.png","ox":17,"oy":59,"w":35,"h":73},"ginger":{"name":"Lidded jar","f":"g_gh_plinth_marble_ginger.png","ox":17,"oy":57,"w":35,"h":71},"lacquer":{"name":"Black lacquer vase","f":"g_gh_plinth_marble_lacquer.png","ox":17,"oy":61,"w":35,"h":75},"cup":{"name":"Gold cup","f":"g_gh_plinth_marble_cup.png","ox":17,"oy":51,"w":35,"h":65}}},"gh_plinth_black":{"f":"g_gh_plinth_black.png","ox":17,"oy":39,"w":35,"h":53,"name":"Black plinth","optLabel":"On it","rare0":"none","opts":{"none":{"name":"Nothing","f":"g_gh_plinth_black.png"},"meiping":{"name":"Blue-and-white vase","f":"g_gh_plinth_black_meiping.png","ox":17,"oy":62,"w":35,"h":76},"amphora":{"name":"Amphora","f":"g_gh_plinth_black_amphora.png","ox":17,"oy":61,"w":35,"h":75},"celadon":{"name":"Celadon vase","f":"g_gh_plinth_black_celadon.png","ox":17,"oy":59,"w":35,"h":73},"ginger":{"name":"Lidded jar","f":"g_gh_plinth_black_ginger.png","ox":17,"oy":57,"w":35,"h":71},"lacquer":{"name":"Black lacquer vase","f":"g_gh_plinth_black_lacquer.png","ox":17,"oy":61,"w":35,"h":75},"cup":{"name":"Gold cup","f":"g_gh_plinth_black_cup.png","ox":17,"oy":51,"w":35,"h":65}}},"gh_plinth_column":{"f":"g_gh_plinth_column.png","ox":12,"oy":36,"w":24,"h":46,"name":"Fluted column","optLabel":"On it","rare0":"none","opts":{"none":{"name":"Nothing","f":"g_gh_plinth_column.png"},"meiping":{"name":"Blue-and-white vase","f":"g_gh_plinth_column_meiping.png","ox":12,"oy":61,"w":24,"h":71},"amphora":{"name":"Amphora","f":"g_gh_plinth_column_amphora.png","ox":12,"oy":61,"w":24,"h":71},"celadon":{"name":"Celadon vase","f":"g_gh_plinth_column_celadon.png","ox":12,"oy":59,"w":24,"h":69},"ginger":{"name":"Lidded jar","f":"g_gh_plinth_column_ginger.png","ox":12,"oy":57,"w":24,"h":67},"lacquer":{"name":"Black lacquer vase","f":"g_gh_plinth_column_lacquer.png","ox":12,"oy":61,"w":24,"h":71},"cup":{"name":"Gold cup","f":"g_gh_plinth_column_cup.png","ox":12,"oy":51,"w":24,"h":61}}},"gh_placard":{"f":"g_gh_placard.png","ox":10,"oy":34,"w":22,"h":43,"name":"Placard","pic":{"w":6,"h":5,"at":[[-3.55,-33.73],[1.85,-31.03],[-6.14,-28.75]]}},"gh_placard_r":{"f":"g_gh_placard_r.png","ox":12,"oy":34,"w":23,"h":43,"name":"Placard","pic":{"w":6,"h":5,"at":[[-7.07,-28.42],[-1.67,-31.12],[-4.48,-23.44]]}},"plant_yukka":{"f":"g_plant_yukka.png","ox":23,"oy":66,"w":44,"h":77,"name":"Yukka palm"},"plant_fruittree":{"f":"g_plant_fruittree.png","ox":13,"oy":39,"w":25,"h":50,"name":"Fruit tree"},"plant_bigcactus":{"f":"g_plant_bigcactus.png","ox":13,"oy":43,"w":25,"h":54,"name":"Big cactus"},"plant_minibonsai":{"f":"g_plant_minibonsai.png","ox":16,"oy":24,"w":33,"h":34,"name":"Bonsai, small"},"plant_pineapple":{"f":"g_plant_pineapple.png","ox":13,"oy":37,"w":29,"h":48,"name":"Pineapple plant"},"mark_year":{"f":"g_mark_year.png","ox":32,"oy":8,"w":80,"h":41,"name":"Year plate, brass","optLabel":"Year","rare0":"2026","flat":true,"opts":{"2024":{"name":"2024","f":"g_mark_year_2024.png","ox":32,"oy":8,"w":80,"h":41},"2025":{"name":"2025","f":"g_mark_year_2025.png","ox":32,"oy":8,"w":80,"h":41},"2026":{"name":"2026","f":"g_mark_year_2026.png","ox":32,"oy":8,"w":80,"h":41},"2027":{"name":"2027","f":"g_mark_year_2027.png","ox":32,"oy":8,"w":80,"h":41},"2028":{"name":"2028","f":"g_mark_year_2028.png","ox":32,"oy":8,"w":80,"h":41},"2029":{"name":"2029","f":"g_mark_year_2029.png","ox":32,"oy":8,"w":80,"h":41},"2030":{"name":"2030","f":"g_mark_year_2030.png","ox":32,"oy":8,"w":80,"h":41},"2031":{"name":"2031","f":"g_mark_year_2031.png","ox":32,"oy":8,"w":80,"h":41},"2032":{"name":"2032","f":"g_mark_year_2032.png","ox":32,"oy":8,"w":80,"h":41}}},"mark_year_r":{"f":"g_mark_year_r.png","ox":48,"oy":8,"w":80,"h":41,"name":"Year plate, brass","optLabel":"Year","rare0":"2026","flat":true,"opts":{"2024":{"name":"2024","f":"g_mark_year_r_2024.png","ox":48,"oy":8,"w":80,"h":41},"2025":{"name":"2025","f":"g_mark_year_r_2025.png","ox":48,"oy":8,"w":80,"h":41},"2026":{"name":"2026","f":"g_mark_year_r_2026.png","ox":48,"oy":8,"w":80,"h":41},"2027":{"name":"2027","f":"g_mark_year_r_2027.png","ox":48,"oy":8,"w":80,"h":41},"2028":{"name":"2028","f":"g_mark_year_r_2028.png","ox":48,"oy":8,"w":80,"h":41},"2029":{"name":"2029","f":"g_mark_year_r_2029.png","ox":48,"oy":8,"w":80,"h":41},"2030":{"name":"2030","f":"g_mark_year_r_2030.png","ox":48,"oy":8,"w":80,"h":41},"2031":{"name":"2031","f":"g_mark_year_r_2031.png","ox":48,"oy":8,"w":80,"h":41},"2032":{"name":"2032","f":"g_mark_year_r_2032.png","ox":48,"oy":8,"w":80,"h":41}}},"mark_year_steel":{"f":"g_mark_year_steel.png","ox":32,"oy":8,"w":80,"h":41,"name":"Year plate, steel","optLabel":"Year","rare0":"2026","flat":true,"opts":{"2024":{"name":"2024","f":"g_mark_year_steel_2024.png","ox":32,"oy":8,"w":80,"h":41},"2025":{"name":"2025","f":"g_mark_year_steel_2025.png","ox":32,"oy":8,"w":80,"h":41},"2026":{"name":"2026","f":"g_mark_year_steel_2026.png","ox":32,"oy":8,"w":80,"h":41},"2027":{"name":"2027","f":"g_mark_year_steel_2027.png","ox":32,"oy":8,"w":80,"h":41},"2028":{"name":"2028","f":"g_mark_year_steel_2028.png","ox":32,"oy":8,"w":80,"h":41},"2029":{"name":"2029","f":"g_mark_year_steel_2029.png","ox":32,"oy":8,"w":80,"h":41},"2030":{"name":"2030","f":"g_mark_year_steel_2030.png","ox":32,"oy":8,"w":80,"h":41},"2031":{"name":"2031","f":"g_mark_year_steel_2031.png","ox":32,"oy":8,"w":80,"h":41},"2032":{"name":"2032","f":"g_mark_year_steel_2032.png","ox":32,"oy":8,"w":80,"h":41}}},"mark_year_steel_r":{"f":"g_mark_year_steel_r.png","ox":48,"oy":8,"w":80,"h":41,"name":"Year plate, steel","optLabel":"Year","rare0":"2026","flat":true,"opts":{"2024":{"name":"2024","f":"g_mark_year_steel_r_2024.png","ox":48,"oy":8,"w":80,"h":41},"2025":{"name":"2025","f":"g_mark_year_steel_r_2025.png","ox":48,"oy":8,"w":80,"h":41},"2026":{"name":"2026","f":"g_mark_year_steel_r_2026.png","ox":48,"oy":8,"w":80,"h":41},"2027":{"name":"2027","f":"g_mark_year_steel_r_2027.png","ox":48,"oy":8,"w":80,"h":41},"2028":{"name":"2028","f":"g_mark_year_steel_r_2028.png","ox":48,"oy":8,"w":80,"h":41},"2029":{"name":"2029","f":"g_mark_year_steel_r_2029.png","ox":48,"oy":8,"w":80,"h":41},"2030":{"name":"2030","f":"g_mark_year_steel_r_2030.png","ox":48,"oy":8,"w":80,"h":41},"2031":{"name":"2031","f":"g_mark_year_steel_r_2031.png","ox":48,"oy":8,"w":80,"h":41},"2032":{"name":"2032","f":"g_mark_year_steel_r_2032.png","ox":48,"oy":8,"w":80,"h":41}}}}; if (typeof module !== "undefined") { module.exports = L; L.floor = F; } else { window.WALL_ITEMS = L; window.FLOOR_PIECES = F; } })();

} };
MODULES["png-decode.js"] = { dir: "/site/tools", run: function (module, exports, require, __dirname) {
/* Just enough PNG reader to get pixels back out of a file.

   tools/png-encode.js writes them; this reads them, which is what any check
   on the artwork needs — the browser refuses getImageData on a canvas that
   has touched furniindex.com, so measuring a sprite has to happen here.

   Handles the colour types these files actually use: RGBA, RGB, greyscale
   and palette, with the five standard filters, at 8 bits and — for greyscale
   and palette, which are the only ones PNG allows to be packed — at 1, 2 and
   4. Interlaced images are refused rather than half-read. */

const zlib = require("zlib");
const fs = require("fs");

const CHANNELS = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

function decodePng(buf) {
    if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error("not a png");

    let p = 8, ihdr = null, palette = null, trns = null;
    const idat = [];
    while (p < buf.length) {
        const len = buf.readUInt32BE(p);
        const type = buf.toString("latin1", p + 4, p + 8);
        const body = buf.subarray(p + 8, p + 8 + len);
        if (type === "IHDR") {
            ihdr = {
                w: body.readUInt32BE(0), h: body.readUInt32BE(4),
                depth: body[8], colour: body[9], interlace: body[12]
            };
        } else if (type === "PLTE") palette = body;
        else if (type === "tRNS") trns = body;
        else if (type === "IDAT") idat.push(body);
        else if (type === "IEND") break;
        p += 12 + len;
    }
    if (!ihdr) throw new Error("no IHDR");
    if (ihdr.interlace) throw new Error("interlaced png not supported");
    if (ihdr.depth !== 8 && !(ihdr.depth < 8 && (ihdr.colour === 0 || ihdr.colour === 3)))
        throw new Error(`unsupported bit depth ${ihdr.depth}`);

    const { w, h, colour } = ihdr;
    const ch = CHANNELS[colour];
    if (!ch) throw new Error(`unsupported colour type ${colour}`);

    const raw = zlib.inflateSync(Buffer.concat(idat));
    /* Sub-byte depths: 1, 2 and 4 bits, packed high bits first and padded to a
       whole byte at the end of each row. Only greyscale and palette images can
       be packed that way, which is the check above. FurniIndex publish some of
       their artwork as 4-bit palette PNGs — a file this reader used to refuse
       outright, which is not a failure a caller should have to work around. */
    const stride = ihdr.depth === 8 ? w * ch : Math.ceil(w * ihdr.depth / 8);
    const out = Buffer.alloc(w * h * 4);

    let prev = Buffer.alloc(stride);
    for (let y = 0; y < h; y++) {
        const filter = raw[y * (stride + 1)];
        const line = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));

        // Undo the per-scanline filter. `a` is the pixel to the left, `b`
        // above, `c` above-left — all in BYTES, hence the ch stride.
        for (let i = 0; i < stride; i++) {
            const a = i >= ch ? line[i - ch] : 0;
            const b = prev[i];
            const c = i >= ch ? prev[i - ch] : 0;
            let v = line[i];
            if (filter === 1) v += a;
            else if (filter === 2) v += b;
            else if (filter === 3) v += (a + b) >> 1;
            else if (filter === 4) {
                const pp = a + b - c;
                const pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c);
                v += (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c);
            }
            line[i] = v & 255;
        }
        prev = line;

        // Unpack a sub-byte row into one byte per sample before reading it.
        const row = ihdr.depth === 8 ? line : (() => {
            const d = ihdr.depth, per = 8 / d, mask = (1 << d) - 1;
            const b = Buffer.alloc(w);
            for (let x = 0; x < w; x++) {
                const shift = 8 - d * ((x % per) + 1);
                b[x] = (line[(x / per) | 0] >> shift) & mask;
            }
            return b;
        })();

        for (let x = 0; x < w; x++) {
            const o = (y * w + x) * 4;
            const i = ihdr.depth === 8 ? x * ch : x;
            const line = row;
            if (colour === 6) { out[o] = line[i]; out[o + 1] = line[i + 1]; out[o + 2] = line[i + 2]; out[o + 3] = line[i + 3]; }
            else if (colour === 2) { out[o] = line[i]; out[o + 1] = line[i + 1]; out[o + 2] = line[i + 2]; out[o + 3] = 255; }
            else if (colour === 0) {
                // A 4-bit grey of 15 is white, not near-black: scale to 0-255.
                const g = ihdr.depth === 8 ? line[i] : Math.round(line[i] * 255 / ((1 << ihdr.depth) - 1));
                out[o] = out[o + 1] = out[o + 2] = g; out[o + 3] = 255;
            }
            else if (colour === 4) { out[o] = out[o + 1] = out[o + 2] = line[i]; out[o + 3] = line[i + 1]; }
            else if (colour === 3) {
                const idx = line[i];
                out[o] = palette[idx * 3]; out[o + 1] = palette[idx * 3 + 1]; out[o + 2] = palette[idx * 3 + 2];
                out[o + 3] = trns && idx < trns.length ? trns[idx] : 255;
            }
        }
    }
    return { w, h, rgba: out };
}

const readPng = (file) => decodePng(fs.readFileSync(file));

/* The box of pixels that are actually drawn. x1/y1 are EXCLUSIVE. Returns
   null for a fully transparent image rather than an inside-out box. */
function opaqueBox(img, alphaMin) {
    const min = alphaMin === undefined ? 8 : alphaMin;
    let x0 = img.w, x1 = -1, y0 = img.h, y1 = -1;
    for (let y = 0; y < img.h; y++) {
        for (let x = 0; x < img.w; x++) {
            if (img.rgba[(y * img.w + x) * 4 + 3] <= min) continue;
            if (x < x0) x0 = x;
            if (x > x1) x1 = x;
            if (y < y0) y0 = y;
            if (y > y1) y1 = y;
        }
    }
    if (x1 < 0) return null;
    return { x0, y0, x1: x1 + 1, y1: y1 + 1, w: x1 + 1 - x0, h: y1 + 1 - y0 };
}

module.exports = { decodePng, readPng, opaqueBox };

} };
/* What the renderer in a browser is asked to do: the same as render/worker.js and the local server's /api/lift and /api/sign. */
let W = null, ready = null;
const maps = new Map();
const TILE = 512;
const isBlank = d => { for (let i = 0; i < d.length; i += 4) if ((d[i] || d[i + 1] || d[i + 2]) && !(d[i] === 7 && d[i + 1] === 6 && d[i + 2] === 10)) return false; return true; };
const solidCopy = d => { const o = new Uint8Array(d.length); o.set(d); for (let i = 0; i < o.length; i += 4) { if (o[i] === 7 && o[i + 1] === 6 && o[i + 2] === 10) o[i] = o[i + 1] = o[i + 2] = 0; o[i + 3] = 255; } return o; };
function lift(way, slide) {
    const bw = 180, bh = 200, ax = 40, ay = 160, b = new W.Buf(bw, bh);
    for (let i = 0; i < b.d.length; i += 4) { b.d[i] = 255; b.d[i + 1] = 0; b.d[i + 2] = 255; b.d[i + 3] = 255; }
    const fake = { b, z: 0, ox: ax, oy: ay, lamps: [], sprites: [], S(x, y) { return [Math.round((x - y) * 16) + ax, Math.round((x + y) * 8) + ay]; }, WX(x, y, u, h) { const p = this.S(x, y); return [p[0] + u, p[1] + Math.floor(u / 2) - h]; } };
    W.lift(fake, 0, 0, slide >= 1 ? { open: true } : { slide });
    W.recolour(b, way, [0, 0, bw, bh]);
    for (let i = 0; i < b.d.length; i += 4) if (b.d[i] === 255 && b.d[i + 1] === 0 && b.d[i + 2] === 255) b.d[i + 3] = 0;
    return { w: bw, h: bh, d: b.d };
}
function sign(q) {
    /* the job's own limits, whatever the page sent (15 Nov 2026): a sign up to 400 x 200 (the renderer's longest board, hw3.js SIGN_MAX_W), its name up to 120 letters */
    const clampN = (v, hi) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(0, Math.min(hi, n)) : 0; };
    const sw = clampN(q.w, 400), sh = clampN(q.h, 200), name = [...String(q.name == null ? "" : q.name)].slice(0, 120).join(""), bw = Math.max(sw, 240) + 40, bh = (bw >> 1) + Math.max(sh, 100) + 60, cx = bw >> 1, cy = bh - (bw >> 2) - 20, b = new W.Buf(bw, bh);
    for (let i = 0; i < b.d.length; i += 4) { b.d[i] = 255; b.d[i + 1] = 0; b.d[i + 2] = 255; b.d[i + 3] = 255; }
    if (q.stair) W.stairPlaque(b, cx, cy, name);
    else W.signIso(b, cx, cy, name, { alongY: q.y === "1", max: 14, w: sw || undefined, h: sh || undefined, way: q.way });
    for (let i = 0; i < b.d.length; i += 4) { if (b.d[i + 1] !== 0 || b.d[i] !== b.d[i + 2]) continue; if (b.d[i] === 255) b.d[i + 3] = 0; else { b.d[i] = 0; b.d[i + 2] = 0; b.d[i + 3] = 115; } }
    return { w: bw, h: bh, d: b.d, cx, cy };
}
const send = (id, o, buf) => postMessage({ id, ...o }, buf || []);
onmessage = async e => {
    const job = e.data;
    try {
        if (job.type === "start") {
            mazeList = job.names.map(n => "x\t" + n).join("\n");
            /* the art from the page when another thread has loaded it already, or fetched here; wantArt: send it back, for the others */
            if (!ready) ready = (job.art ? Promise.resolve(artIn(job.art)) : loadArt(job.base)).then(() => { W = requireFrom(ROOT)("hw3.js"); });
            await ready;
            const font = {}; for (const ch in W.H.VOL.vb) font[ch] = W.H.VOL.vb[ch].w;
            return send(job.id, job.wantArt ? { font, art: artOut() } : { font });
        }
        await ready;
        if (job.type === "report") { let report; try { report = W.fromMap(JSON.parse(job.text), job.names).report; } catch (err) { report = { error: String(err && err.message || err) }; } return send(job.id, { report }); }
        if (job.type === "map") { maps.set(job.v, JSON.parse(job.text)); while (maps.size > 4) maps.delete(maps.keys().next().value); return send(job.id, { ok: true }); }
        if (job.type === "tile") {
            const map = maps.get(job.v); if (!map) return send(job.id, { needMap: true });
            const { x, y, w, h } = job, cx = x + w / 2, cy = y + h / 2, MX = (cx + 2 * cy) / 32, MY = (2 * cy - cx) / 32;
            const pad = job.pad || 0, world = W.build({ map, names: job.names, liftOpen: job.liftOpen, cut: job.cut, light: job.light, clip: [MX, MY, 0, w + 2 * pad, h + 2 * pad] });      // pad: what stands just outside the square still gets its say on the square
            const c = world.at(MX, MY, 0), crop = world.b.crop(c[0] - w / 2, c[1] - h / 2, w, h), d = new Uint8Array(crop.d);
            return send(job.id, { w, h, d }, [d.buffer]);
        }
        /* A whole time of day, for publishing: every square with anything on it */
        if (job.type === "mood") {
            const world = W.build({ map: JSON.parse(job.text), names: job.names, light: job.light }), b = world.b, o = world.at(0, 0, 0), out = [];
            const tx0 = Math.floor(-o[0] / TILE), ty0 = Math.floor(-o[1] / TILE), tx1 = Math.ceil((b.w - o[0]) / TILE), ty1 = Math.ceil((b.h - o[1]) / TILE);
            for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
                const v = b.crop(o[0] + tx * TILE, o[1] + ty * TILE, TILE, TILE); if (isBlank(v.d)) continue;
                out.push({ tx, ty, d: solidCopy(v.d) });
            }
            return send(job.id, { tiles: out }, out.map(t => t.d.buffer));
        }
        if (job.type === "lift" || job.type === "sign") {
            const r = job.type === "lift" ? lift(job.way, job.slide) : sign(job.q), d = new Uint8Array(r.d);
            return send(job.id, { w: r.w, h: r.h, d, cx: r.cx, cy: r.cy }, [d.buffer]);
        }
        throw new Error("No such job: " + job.type);
    } catch (err) { send(job.id, { error: String(err && err.stack || err) }); }
};

