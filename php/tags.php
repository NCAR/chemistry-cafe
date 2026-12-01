<?php

include('config.php'); 
include_once('CampReactionArrhenius.php');
include_once('CampReactionTroe.php');
include_once('CustomReaction.php');

switch($_GET['action'])  {
//switch('tstfilewrite')  { // testing :  php < thisfile.php
    case 'get_all_branches' :
            get_all_branches();
            break;

    case 'get_all_tags' :
            get_all_tags();
            break;

    case 'export_tag' :
            export_tag();
            break;
  
    case 'create_tag' :
            create_tag();
            break;
  
    case 'create_branch_from_tag' :
            create_branch_from_tag();
            break;
  
    case 'get_user_id' :
            get_user_id();
            break;

    case 'update_user_tag_info' :
            update_user_tag_info();
            break;

    case 'tstfilewrite' :
            global $con;
            $id = 298;
            $branch_id = 78;
            $tags = pg_query($con,"SELECT filename,branch_id FROM tags WHERE id = ".$id.";");
            $tagref= pg_fetch_array($tags,0,$result_type = PGSQL_ASSOC);
            $tagdir = '/home/some_testers_dir/testdir/'.$tagref['filename'];
            $branch_id = $tagref['branch_id'];
            if( is_dir( $tagdir )) die ('directory exists: '.$tagdir."\n");
            if( !mkdir($tagdir)) die ('Can not make directory: '.$tagdir."\n");
            //write_cesm_tag_file($tagdir,$tagref['filename'],$id, $branch_id);
            //write_kpp_tag_file($tagdir,$tagref['filename'],$id, $branch_id);
            //write_tex($tagdir,$tagref['filename'],$id, $branch_id);
            write_music_box_tag_file($tagdir, $tagref['filename'], $id, $branch_id);
            break;

}


function recurse_copy($src,$dst) { 
    $dir = opendir($src); 
    @mkdir($dst); 
    while(false !== ( $file = readdir($dir)) ) { 
        if (( $file != '.' ) && ( $file != '..' )) { 
            if ( is_dir($src . '/' . $file) ) { 
                recurse_copy($src . '/' . $file,$dst . '/' . $file); 
            } 
            else { 
                copy($src . '/' . $file,$dst . '/' . $file); 
            } 
        } 
    } 
    closedir($dir); 
} 
function get_all_branches() {

    global $con;

    $result = pg_prepare($con, "get_all_branches",
            "SELECT id, name FROM branches WHERE not(branches.deprecated);");

    $branches = pg_execute($con, "get_all_branches", array());
    $branchlist = array();
    while ($branch = pg_fetch_array($branches))
    {
        $row_array['id'] =  $branch['id'];
        $row_array['name']=  $branch['name'];
        array_push($branchlist, $row_array);
    }
    print_r(json_encode($branchlist));
    return json_encode($branchlist);
}

function get_all_tags() {

// given_name, user_id, branch_id, id, date, buggy
    global $con;

    $result = pg_query($con, 
       "SELECT t.id, t.given_name, t.filename, u.initials, b.name AS branchname, b.id AS branch_id, date(t.date - interval '7 hours'), t.buggy 
        FROM tags AS t
        INNER JOIN users AS u
        ON u.id=t.user_id
        INNER JOIN branches AS b
        ON b.id=t.branch_id
        ORDER BY t.id DESC;");

    $taglist = array();
    while ($tag = pg_fetch_array($result))
    {
        $row_array['id'] =  $tag['id'];
        $row_array['given_name']=  $tag['given_name'];
        $row_array['filename']=  $tag['filename'];
        $row_array['initials'] =  $tag['initials'];
        $row_array['branchname'] =  $tag['branchname'];
        $row_array['branch_id'] =  $tag['branch_id'];
        $row_array['date'] =  $tag['date'];
        $row_array['buggy'] = ($tag['buggy']=='t');
        $row_array['previousComments'] = get_all_comments_for_tag($row_array['id']);
        array_push($taglist, $row_array);
    }
    print_r(json_encode($taglist));
    return json_encode($taglist);
}

function download($tagid) {
// cause browser to send file to new window 
// with disposition causing "download"

    global $con;

    $tags = pg_query($con,"SELECT filename FROM tags WHERE id =".$tagid.";");
    $tagref= pg_fetch_array($tags,0,$result_type = PGSQL_ASSOC);
    $tagfile = $tagref['filename'].".tar";
    $pathtagfile = "../tag_files/".$tagfile;

    if (file_exists($pathtagfile)) {

        header("Content-Type: application/tar");
        header("Content-Disposition: attachment; filename=".$tagfile);
        header("Content-Length:".filesize($pathtagfile));
        header("Content-Transfer-Encoding: binary");
        readfile($pathtagfile);

        exit;

    } else {
        die("Error: File not found.");
    }

}

function create_branch_from_tag() {

    global $con;


    $data = json_decode(file_get_contents("php://input"));
    $new_branch_name = $data->new_branch_name;
    $source_tag_id = $data->tag_id;

    // Start transaction
    $safe_to_commit = true; // so far everything seems normal
    pg_query($con, "BEGIN;") or die("Could not start transaction\n");
    $out = "Begin Transaction, new branch name".$new_branch_name." /n";

    // Create branch
    $result = pg_prepare($con, "create_branch","INSERT INTO branches (name) VALUES ($1) RETURNING id;");
    $result = pg_execute($con, "create_branch",array($new_branch_name));

    if($result){
        $row = pg_fetch_array($result);
        $branch_id = $row[0];
        $out .= "New branch id:".$branch_id." /n";
    } else {
        $safe_to_commit = false;
        pg_query($con, "ROLLBACK") or die("Transaction commit failed\n");
        $out = $out . "\nROLLBACK  transaction\n";
    }

    // set reactions to not-obsolete for all in tag
    $result = pg_query($con, "UPDATE reactions AS r
                              SET obsolete = FALSE
                              FROM tag_reactions AS t
                              WHERE r.id = t.reaction_id
                              AND t.tag_id =".$source_tag_id.";");
    if($result){
        $out .= "All tagged reactions made not-obsolete /n";
    } else {
        $safe_to_commit = false;
        pg_query($con, "ROLLBACK") or die("Transaction commit failed\n");
    }

    // set photolysis to not-obsolete for all in tag
    $result = pg_query($con, "UPDATE photolysis AS p
                              SET obsolete = FALSE
                              FROM tag_photolysis AS t
                              WHERE p.id = t.photolysis_id
                              AND t.tag_id =".$source_tag_id.";");
    if($result){
        $out .= "All tagged photolysis reactions made not-obsolete /n";
    } else {
        $safe_to_commit = false;
        pg_query($con, "ROLLBACK") or die("Transaction commit failed\n");
    }
    
    // connect branch to photolysis in tag
    $qry = "INSERT INTO branchphotolysis (branch_id, photolysis_id)
                                  SELECT ".$branch_id.",photolysis_id
                                  FROM tag_photolysis AS t
                                  WHERE t.tag_id =".$source_tag_id.";" ;

    $out .="/n query:".$qry."/n";

    $result = pg_query($con, $qry);
    if($result){
        $out .= "All tagged photolysis placed on branch /n";
    } else {
        $safe_to_commit = false;
        pg_query($con, "ROLLBACK") or die("Transaction commit failed\n");
    }
    
    // connect branch to photolysis in tag
    $result = pg_query($con, "INSERT INTO branchreactions (branch_id, reaction_id)
                                  SELECT ".$branch_id.",reaction_id
                                  FROM tag_reactions AS t
                                  WHERE t.tag_id =".$source_tag_id.";");
    if($result){
        $out .= "All tagged reactions placed on branch /n";
    } else {
        $safe_to_commit = false;
        pg_query($con, "ROLLBACK") or die("Transaction commit failed\n");
    }

    // Commit Transaction
    pg_query($con, "COMMIT") or die("Transaction commit failed\n");
    $out = $out . "\nCommiting transaction\n";
    
    print_r(json_encode($out));
    return json_encode($out);
}


    

function create_tag() {

    global $con;

    $data = json_decode(file_get_contents("php://input"));
    $given_name= $data->given_name  ;
    $branch_id= $data->branch_id;
    $branch_name= $data->branch_name;
    $comment= $data->comment;
    // get user_id
    $user_id = get_user_id();

    // Useful database queries
    $result = pg_prepare($con, "add_comment", "INSERT INTO comments (note, user_id) VALUES ($1,$2) RETURNING id");
    $result = pg_prepare($con, "create_tag",
            "INSERT INTO tags (given_name, user_id, branch_id)VALUES ($1, $2, $3) RETURNING id;"); 

    // put comment in DB
    $cid = pg_execute($con, "add_comment", array($comment,$user_id));
    $comment_id = pg_fetch_array($cid)[0];

    // put tag in DB
    $tid = pg_execute($con, "create_tag", array($given_name, $user_id, $branch_id));
    $tag_id = pg_fetch_array($tid)[0];

    //parent directory for all preprocessor files
    $normalized_name = preg_replace('/[^a-zA-Z0-9_.]/', '_', $branch_name);

    $target_file_name = "MZ".$tag_id."_".trim($normalized_name)."_".date("Ymd");
    $target_dir = '../tag_files/'.$target_file_name;
    if(!is_dir($target_dir)) {
        mkdir($target_dir);
    }

    $result = pg_query($con, "UPDATE tags SET filename ='".$target_file_name."' WHERE id=".$tag_id.";");

    // connect tag to comment
    $result = pg_query($con, "INSERT INTO tag_comments (tag_id, comment_id) VALUES (".$tag_id.",".$comment_id.");");

    // for each branchreaction with branch_id, create tag_reaction
    $result = pg_query($con, "INSERT INTO tag_reactions (tag_id, reaction_id) SELECT ".$tag_id.",reaction_id FROM branchreactions WHERE branch_id =".$branch_id.";");

    // for each branchphotolysis with branch_id, create tag_photolysis
    $result = pg_query($con, "INSERT INTO tag_photolysis (tag_id, photolysis_id) SELECT ".$tag_id.",photolysis_id FROM branchphotolysis WHERE branch_id =".$branch_id.";");

    write_cesm_tag_file($target_dir,$target_file_name, $tag_id, $branch_id);
    write_kpp_tag_file($target_dir, $target_file_name, $tag_id, $branch_id);
    write_tex($target_dir,$target_file_name, $tag_id, $branch_id);
    write_music_box_tag_file($target_dir, $target_file_name, $tag_id, $branch_id);

    //tar up the files
    exec("cd ../tag_files ; tar -cf ".$target_file_name.".tar ".$target_file_name);
}

function get_user_id(){

    $user_name = $_COOKIE['chemdb_id'];

    global $con ;

    //find id of person uploading file
    $id_res = pg_query($con, "SELECT id FROM users WHERE username ='".$user_name."';");
    $id_v = pg_fetch_array($id_res);
    $user_id = $id_v['id'];
    return $user_id;
}

function export_tag (){
     $tagid = $_GET['id'];
     download($tagid);
}

function update_user_tag_info() {

    $file_handle = fopen("debug.txt","w");

    $user_id = get_user_id();

    $data = json_decode(file_get_contents("php://input"));
    $tag_id = $data->tag_id;
    $given_name = $data->given_name;
    $buggy = $data->buggy;
    $comment = $data->comment;

    global $con ;

    // add comment
    $result = pg_prepare($con, "add_comment", "INSERT INTO comments (note, user_id) VALUES ($1,$2) RETURNING id");
    $cid = pg_execute($con, "add_comment", array($comment,$user_id));
    $comment_id = pg_fetch_array($cid)[0];

    // link to tag
    $result = pg_query($con, "INSERT INTO tag_comments (tag_id, comment_id) VALUES (".$tag_id.",".$comment_id.");");
    
    //update tag with buggy and given_name
    if( $buggy == 'true'){
        $result = pg_query($con, "UPDATE tags SET given_name ='".$given_name."', buggy = TRUE WHERE id=".$tag_id.";");
    } else {
        $result = pg_query($con, "UPDATE tags SET given_name ='".$given_name."', buggy = FALSE WHERE id=".$tag_id.";");
    }
 
    return;
}

function get_all_comments_for_tag($tag_id){
    global $con;
    
    $previous_comments = [];
    $comments = pg_query($con,
        "SELECT (u.initials || ' : ' || date(c.date - interval '7 hours') || ' : ' || c.note ) AS comment 
            FROM comments AS c 
            INNER JOIN users AS u 
            ON u.id=user_id 
            INNER JOIN tag_comments AS tc
            ON tc.comment_id=c.id
            WHERE tc.tag_id = ".$tag_id.
            "ORDER BY c.date DESC;" );
    while($row = pg_fetch_array($comments))
    {
        //$row_array['comment']=$row['comment'];
        $broken_line = explode("\n",$row['comment']);
        foreach($broken_line as &$line){
            array_push($previous_comments, $line);
        }
    }
    return $previous_comments;
}

function write_tex($tag_dir, $target_file_name, $tag_id, $branch_id){

    global $con;
    // write file $target_file_name with data in $tag_id

   $tex_dir = $tag_dir.'/tex';

   if(!is_dir($tex_dir)) {
        mkdir($tex_dir);
    }

   $tex_file = fopen($tex_dir."/".$target_file_name.".tex",'w');
   $photo_header=<<<END
\\documentclass[gmd,ms]{copernicus}

\\begin{document}

\\title{"$target_file_name" mechanism}

\\begin{table*}[t]
\\caption{Photolysis reactions}
\\begin{tabular}{p{3.5cm}lp{9cm}}
\\hline
Reactant  & & Products \\\\
\\hline  \n
END;

   $photo_footer=<<<END
\\hline
\\end{tabular}
\\end{table*}
\\newpage \n
END;


    $chem_header=<<<END
\\begin{table*}[t]
\\caption{Kinetic reactions}
\\begin{tabular}{p{3cm}lp{6cm}p{4cm}}
\\hline
Reactant  & & Products & Rate\\\\
\\hline \n
END;

    $chem_footer=<<<END
\\hline
\\end{tabular}
\\end{table*}
\\end{document} \n
END;

    fwrite($tex_file,$photo_header);

    $hnu = "h$\\nu$";
    $lf = "    \\\\\n";
    $arrow = "    & $\\rightarrow$ &  ";

    $groups = pg_query($con,"SELECT id, description, ordering FROM photolysis_groups ORDER BY ordering ASC;");

    $result = pg_prepare($con,"get_t_products",
            "SELECT moleculename, coefficient 
             FROM photolysisproducts AS pp 
             WHERE pp.photolysisid = $1");

    while($group = pg_fetch_array($groups)){

        $photolysis_query =
            "SELECT p.id, p.rate, p.moleculename, p.group_id, p.wrf_photo_rates_id, wr.name as wrname, p.wrf_photo_rates_coeff as wrcoeff
             FROM photolysis AS p 
             INNER JOIN tag_photolysis AS tp 
             ON tp.photolysis_id=p.id 
             INNER JOIN wrf_photo_rates AS wr
             ON wr.id = p.wrf_photo_rates_id
             WHERE tp.tag_id =".$tag_id."
             AND p.group_id =".$group['id']."
             ORDER BY p.moleculename ASC;";

        $photo_reaction = pg_query($con, $photolysis_query);

        while($p = pg_fetch_array($photo_reaction)){

            $p_array = []; // array of strings, each a product of coefficient and molecule
            $p_products = pg_execute($con,"get_t_products",array($p['id']));
            while($pp = pg_fetch_array($p_products)){
                if ($pp['coefficient']){
                    $p_array[] = $pp['coefficient']."*".$pp['moleculename'];
                } else {
                    $p_array[] = $pp['moleculename'];
                }
            }
            $product_string = implode(" + ",$p_array); // combine products for complete yield
            $reaction_string = $p['moleculename']." + ".$hnu.$arrow.$product_string.$lf;
            $reaction_string = str_replace('_', '\_', $reaction_string);

            fwrite($tex_file,$reaction_string);
        }
    }
   fwrite($tex_file,$photo_footer);


    fwrite($tex_file,$chem_header);
    // queries to find reactants, products
    $result = pg_prepare($con,"get_r_tex_products",
        "SELECT moleculename, coefficient 
         FROM reactionproducts AS rp 
         WHERE rp.reaction_id = $1");

    $result = pg_prepare($con,"get_r_tex_reactants",
        "SELECT moleculename
         FROM reactionreactants AS rr 
         WHERE rr.reaction_id = $1");

    $result = pg_prepare($con,"get_group_tex_reactions",
           "SELECT r.id, label, cph, r1, r2, r3, r4, r5, r.group_id, wcr.name
            FROM reactions AS r 
            INNER JOIN tag_reactions AS tr 
            ON tr.reaction_id=r.id 
            LEFT JOIN wrf_custom_rates AS wcr
            ON wcr.id = r.wrf_custom_rate_id
            WHERE tr.tag_id = $1
            AND r.group_id = $2
            ORDER BY r.label ASC;");

    $groups = pg_query($con,"SELECT id, description, ordering FROM reaction_groups ORDER BY ordering ASC;");

    $gas_index = 0;

    while($group = pg_fetch_array($groups)){

        $reactions = pg_execute($con,"get_group_tex_reactions",array($tag_id,$group['id']));

        // for each reaction ($r)
        while($r = pg_fetch_array($reactions)){

            $gas_index = $r['id'];

            // construct rates string
            $rate_string = "";
            $include_mass = true;
            if (!is_null($r['r1']) and !is_null($r['r2']) and !is_null($r['r3']) and !is_null($r['r4']) and !is_null($r['r5']) ) {
                $rate_string = sprintf("TROEE(%5.2e, %.2f, %e, %.2f, %.2f)",$r['r1'],$r['r2'],$r['r3'],$r['r4'],$r['r5']);
                //$include_mass = false; always include M term for tex output
            } elseif (!is_null($r['r1']) and !is_null($r['r2']) and !is_null($r['r3']) and !is_null($r['r4']) ) {
                $rate_string = sprintf("ERROR(%e, %e, %e, %e, TEMP, C_M)",$r['r1'],$r['r2'],$r['r3'],$r['r4']);
            } elseif (!is_null($r['r1']) and !is_null($r['r2']) and !is_null($r['r3'])) {
                $rate_string = sprintf("ERROR(%e, %e, %e, TEMP, C_M)",$r['r1'],$r['r2'],$r['r3']);
            } elseif (!is_null($r['r1']) and !is_null($r['r2']) ) {
                $rate_string = sprintf("%5.2e exp( %.2f / t )",$r['r1'],$r['r2']);
            } elseif (!is_null($r['r1']) ) {
                $rate_string = sprintf("%6.3e",$r['r1']);
            } else if(strpos($r['label'],"usr_") !== false){
                 $rate_string .= $r['name'];
            } else {
                $rate_string = "ERROR(".$r['id'].") ;";
            }

            // construct reactants string
            $no_m_r_array = []; // for testing against species-level reactants
            $r_array = [];
            $r_reactants = pg_execute($con,"get_r_tex_reactants",array($r['id']));
            while($rr = pg_fetch_array($r_reactants)){
                if ($rr['moleculename'] != 'M') {
                    $no_m_r_array[]=$rr['moleculename'];
                }
                if ($include_mass) {
                    $r_array[] = $rr['moleculename'];
                } elseif ($rr['moleculename'] != 'M') {
                    $r_array[] = $rr['moleculename'];
                }
            }
            // test to see if matches species-level reactants
            $reactants_string = implode(" + ",$r_array);

            // construct products string
            $p_array = [];
            $r_products = pg_execute($con,"get_r_tex_products",array($r['id']));
            while($rp = pg_fetch_array($r_products)){
                if ($include_mass) {
                    if($rp['coefficient']){
                        $p_array[] = $rp['coefficient']."*".$rp['moleculename'];
                    } else {
                        $p_array[] = $rp['moleculename'];
                    }
                } elseif ($rp['moleculename'] != 'M') {
                    if($rp['coefficient']){
                        $p_array[] = $rp['coefficient']."*".$rp['moleculename'];
                    } else {
                        $p_array[] = $rp['moleculename'];
                    }
                }
            }

            $products_string = implode(" + ",$p_array);

            if(empty($products_string)){
                $products_string = 'M';
            }

            // write line to file
            // pad each string on the right with spaces to attempt somewhat formatted output
            $pad_string = " ";
            $line = $reactants_string.$arrow.$products_string." & ".$rate_string.$lf;
            $line=str_replace('_', '\_', $line);
            fwrite($tex_file,$line);
        }
    }
    fwrite($tex_file,$chem_footer);


    fclose($tex_file);
    return;

}

function write_kpp_tag_file($tag_dir, $target_file_name, $tag_id, $branch_id){
    global $con;
    // write file $target_file_name with data in $tag_id

    $wrf_dir = $tag_dir.'/wrf';
    if(!is_dir($wrf_dir)) {
        mkdir($wrf_dir);
    }

    $boxmox_dir = $tag_dir.'/boxmox';
    if(!is_dir($boxmox_dir)) {
        mkdir($boxmox_dir);
    }

    //.eqn and .spc files are identical between wrf and boxmox
    //.def has some additional info for boxmox 
    //.hnr is the Henrys Law Data
    $eqn_file = fopen($wrf_dir."/".$target_file_name.".eqn",'w');
    $spc_file = fopen($wrf_dir."/".$target_file_name.".spc",'w');
    $def_file = fopen($wrf_dir."/".$target_file_name.".def",'w');
    $rpt_file = fopen($wrf_dir."/".$target_file_name.".rpt",'w');
    $hnr_file = fopen($wrf_dir."/".$target_file_name.".hnr",'w');

    $b_eqn_file = fopen($boxmox_dir."/".$target_file_name.".eqn",'w');
    $b_spc_file = fopen($boxmox_dir."/".$target_file_name.".spc",'w');
    $b_def_file = fopen($boxmox_dir."/".$target_file_name.".def",'w');
    $b_rpt_file = fopen($boxmox_dir."/".$target_file_name.".rpt",'w');

    // get tag information
    $tagresult = pg_query($con,
       "SELECT t.id, t.given_name, u.initials, b.name AS branchname, b.id AS branch_id, t.date, t.buggy , t.filename
        FROM tags AS t
        INNER JOIN users AS u
        ON u.id=t.user_id
        INNER JOIN branches AS b
        ON b.id=t.branch_id
        WHERE t.id=".$tag_id."
        ORDER BY date DESC;");

    while ($tag = pg_fetch_array($tagresult))
    {
        $tagv['id'] =  $tag['id'];
        $tagv['given_name']=  $tag['given_name'];
        $tagv['initials'] =  $tag['initials'];
        $tagv['branchname'] =  $tag['branchname'];
        $tagv['branch_id'] =  $tag['branch_id'];
        $tagv['date'] =  $tag['date'];
        $tagv['buggy'] = ($tag['buggy']=='t');
        $tagv['filename'] = $tag['filename'];
        $tagv['previousComments'] = get_all_comments_for_tag($tagv['id']);
    }

    // header
    // write header to file    
    fwrite($eqn_file,"// User-given Tag Name: ".$tagv['given_name']."\n");
    fwrite($eqn_file,"// Tag database identifier : ".$tagv['filename']."\n");
    fwrite($eqn_file,"// Tag created by : ".$tagv['initials']."\n");
    fwrite($eqn_file,"// Tag created from branch : ".$tagv['branchname']."\n");
    fwrite($eqn_file,"// Tag created on : ".$tagv['date']."\n");
    fwrite($eqn_file,"// Comments for this tag follow:\n");
    foreach ($tagv['previousComments'] as &$t ){
        fwrite($eqn_file,"//     ".$t."\n");
    }

    // write header 
    fwrite($eqn_file,"# EQUATIONS \n");
    fwrite($eqn_file,"// photorates\n");

    //select unique molecules in tag
    $phot_react = "SELECT moleculename, formula, transport, solve 
            FROM photolysis AS p 
            INNER JOIN molecules AS m ON m.name=p.moleculename 
            INNER JOIN tag_photolysis AS tp ON tp.photolysis_id=p.id WHERE tp.tag_id = ".$tag_id." ";
    $phot_prod = "SELECT moleculename, formula, transport, solve 
            FROM photolysisproducts AS pp 
            INNER JOIN molecules AS m ON m.name=pp.moleculename 
            INNER JOIN tag_photolysis AS tp ON tp.photolysis_id=pp.photolysisid WHERE tp.tag_id = ".$tag_id." ";
    $chem_react = "SELECT moleculename, formula, transport, solve 
            FROM reactionreactants AS rr 
            INNER JOIN molecules AS m ON m.name=rr.moleculename 
            INNER JOIN tag_reactions AS tr ON tr.reaction_id=rr.reaction_id WHERE tr.tag_id = ".$tag_id." ";
    $chem_prod = "SELECT moleculename, formula, transport, solve 
            FROM reactionproducts AS rp 
            INNER JOIN molecules AS m ON m.name=rp.moleculename 
            INNER JOIN tag_reactions AS tr ON tr.reaction_id=rp.reaction_id WHERE tr.tag_id = ".$tag_id." ";

    $molecules_in_tag_query = $phot_react." UNION ".$phot_prod." UNION ".$chem_react." UNION ".$chem_prod ." ORDER BY transport, moleculename;";

    $unsolved_species_query = "
        WITH reactants AS
            (
                SELECT moleculename
                FROM   photolysis AS p 
                INNER JOIN 
                       tag_photolysis AS tp 
                ON     tp.photolysis_id=p.id  
                WHERE  tp.tag_id = ".$tag_id."
                UNION
                SELECT moleculename
                FROM   reactionreactants AS rr 
                INNER JOIN 
                       tag_reactions AS tr 
                ON     tr.reaction_id=rr.reaction_id  
                WHERE  tr.tag_id = ".$tag_id."
           ) 
        SELECT moleculename
        FROM   photolysisproducts AS pp 
        INNER JOIN 
               tag_photolysis AS tp 
        ON     tp.photolysis_id=pp.photolysisid
        WHERE  tp.tag_id = ".$tag_id ."
        AND    moleculename NOT IN (SELECT moleculename FROM reactants)
        UNION
        SELECT moleculename
        FROM   reactionproducts AS rp 
        INNER JOIN 
               tag_reactions AS tr 
        ON     tr.reaction_id=rp.reaction_id
        WHERE  tr.tag_id = ".$tag_id ."
        AND    moleculename NOT IN (SELECT moleculename FROM reactants) 
        ORDER BY moleculename ;";


    // create report of species in mechansim which are not "solution" species.
    $unsolved_result = pg_query($con,$unsolved_species_query);
    fwrite($rpt_file,"Species Appearing only as products\n");
    fwrite($b_rpt_file,"Species Appearing only as products\n");
    while($m = pg_fetch_array($unsolved_result)){
        fwrite($rpt_file," ".$m['moleculename']."\n");
        fwrite($b_rpt_file," ".$m['moleculename']."\n");
    }


    // get species-level diagnostics
    $sql_q="
        SELECT sd.id, sd.name, sd.species_id, sd.family_id, sd.species_id2, sd.family_id2,
               sp1.name as sp1name, fm1.name as fm1name, sp2.name as sp2name, fm2.name as fm2name
        FROM sdiags AS sd
        INNER JOIN mechanism_wrf_sdiags as mws
        ON mws.sdiag_id=sd.id
        LEFT JOIN molecules AS sp1
        ON sp1.id=sd.species_id
        LEFT JOIN molecules AS sp2
        ON sp2.id=sd.species_id2
        LEFT JOIN families AS fm1
        ON fm1.id=sd.family_id
        LEFT JOIN families AS fm2
        ON fm2.id=sd.family_id2
        WHERE mws.mechanism_id = $1;
        ";

    $henrys_law_query = "SELECT name, henrys_law_type, molecular_weight, kh_298, dh_r, k1_298, dh1_r, k2_298, dh2_r FROM molecules WHERE name = $1";
    $result = pg_prepare($con,"henrys_law",$henrys_law_query);

    $sdiagslist = pg_query_params($con, $sql_q, array($branch_id));
    $sdiags = array();
    fwrite($rpt_file,   "\n Species-level Diagnositic Definitions \n");
    fwrite($b_rpt_file, "\n Species-level Diagnositic Definitions \n");
    while($diag = pg_fetch_assoc($sdiagslist))
    {
       $diagrow = array();
       $diagrow['name'] = $diag['name'];
       $diagrow['foundinmech'] = false;
       fwrite($rpt_file, $diag['name'].": ");
       fwrite($b_rpt_file, $diag['name'].": ");
       if ($diag['species_id'] ) {
         $mole=  pg_query($con,'SELECT name from molecules where id='.$diag['species_id']);
         if($mole=pg_fetch_assoc($mole)){
             $diagrow['l1']=array($mole['name']);
         } 
       }
       if ($diag['family_id'] ) {
         $diagrow['l1']=array();
         $molelist=  pg_query($con,'
              SELECT m.name from species_families 
              INNER JOIN molecules AS m
              on m.id=species_families.species_id
              WHERE species_families.families_id='.$diag['family_id']);
         while($mole=pg_fetch_assoc($molelist)){
             array_push($diagrow['l1'],$mole['name']);
         } 
       }
       fwrite($rpt_file, json_encode($diagrow['l1'])." , ");
       fwrite($b_rpt_file, json_encode($diagrow['l1']))." , ";
       if ($diag['species_id2'] ) {
         $mole=  pg_query($con,'SELECT name from molecules where id='.$diag['species_id2']);
         if($mole=pg_fetch_assoc($mole)){
             $diagrow['l2']=array($mole['name']);
         }
       }
       if ($diag['family_id2'] ) {
         $diagrow['l2']=array();
         $molelist=  pg_query($con,'
              SELECT m.name from species_families 
              INNER JOIN molecules AS m
              on m.id=species_families.species_id
              WHERE species_families.families_id='.$diag['family_id2']);
         while($mole=pg_fetch_assoc($molelist)){
             array_push($diagrow['l2'],$mole['name']);
         }
       }
       fwrite($rpt_file, json_encode($diagrow['l2'])."\n");
       fwrite($b_rpt_file, json_encode($diagrow['l2'])."\n");
       array_push($sdiags,$diagrow);
    }

    // get an array of {molecules, molecule->formula} strings
    $molecules_result = pg_query($con,$molecules_in_tag_query);
    $m_array = [];
    $m_array[] = "#DEFVAR";
    while($m = pg_fetch_array($molecules_result)){
        $henrys = pg_execute($con,"henrys_law",array($m['moleculename']));
        while($h = pg_fetch_array($henrys)){
            if($m['moleculename'] !== 'M' && $m['moleculename'] !== 'O2' && $m['moleculename'] !== 'N2' && $m['moleculename'] !== 'H2O') {
                $hlt = (!isset($h['henrys_law_type']) || is_null($h['henrys_law_type'])) ? 'NULL' : $h['henrys_law_type'];
                $mw = (!isset($h['molecular_weight']) || is_null($h['molecular_weight'])) ? 'NULL' : $h['molecular_weight'];
                $kh_298 = (!isset($h['kh_298']) || is_null($h['kh_298'])) ? 'NULL' : $h['kh_298'];
                $dh_r = (!isset($h['dh_r']) || is_null($h['dh_r'])) ? 'NULL' : $h['dh_r'];
                $k1_298 = (!isset($h['k1_298']) || is_null($h['k1_298'])) ? 'NULL' : $h['k1_298'];
                $dh1_r = (!isset($h['dh1_r']) || is_null($h['dh1_r'])) ? 'NULL' : $h['dh1_r'];
                $k2_298 = (!isset($h['k2_298']) || is_null($h['k2_298'])) ? 'NULL' : $h['k2_298'];
                $dh2_r = (!isset($h['dh2_r']) || is_null($h['dh2_r'])) ? 'NULL' : $h['dh2_r'];
                fwrite($hnr_file, $h['name'].",".$hlt.",".$mw.",".$kh_298.",".$dh_r.",".$k1_298.",".$dh1_r.",".$k2_298.",".$dh2_r."\n");
            }
        }
        if($m['moleculename'] !== 'H2O' && $m['moleculename'] !== 'CO2' && $m['moleculename'] !== 'O2' && $m['moleculename'] !== 'N2') {
            // IGNORE means that there are no stoichiometry tests done for the molecules
            $m_array[]=" ".$m['moleculename']." =IGNORE ;";
        }
    }
    $m_array[] = "#DEFFIX";
    $m_array[] = " M = IGNORE ; {air density}";
    $m_array[] = " H2O = IGNORE ;  {water}";
    $m_array[] = " O2 = IGNORE ;";
    $m_array[] = " N2 = IGNORE ;";
    $m_array[] = " CO2 = IGNORE ;";
    
    // join array elements into string with commas and newlines
    $m_text = implode("\n",$m_array);
    // write molecules to .spc file
    fwrite($spc_file,$m_text);
    fclose($spc_file);

    // index to number of equations
    $equation_index = 0;

// photolysis
    // get all photolysis reactions and components (for tag);

    $groups = pg_query($con,"SELECT id, description, ordering FROM photolysis_groups ORDER BY ordering ASC;");

    // for each reaction(p_array element), construct product string
    $result = pg_prepare($con,"get_wrf_rates",
            "SELECT photr, molecule
             FROM wrf_photo_rates AS wpr
             WHERE wpr.name = $1");
    
    $result = pg_prepare($con,"get_kpp_products",
            "SELECT moleculename, coefficient 
             FROM photolysisproducts AS pp 
             WHERE pp.photolysisid = $1");

    while($group = pg_fetch_array($groups)){

        fwrite($eqn_file,"//\n");
        fwrite($eqn_file,"// ".$group['description']."\n");
        fwrite($eqn_file,"//\n");

        $photolysis_query =
            "SELECT p.id, p.rate, p.moleculename, p.group_id, p.wrf_photo_rates_id, wr.name as wrname, p.wrf_photo_rates_coeff as wrcoeff
             FROM photolysis AS p 
             INNER JOIN tag_photolysis AS tp 
             ON tp.photolysis_id=p.id 
             INNER JOIN wrf_photo_rates AS wr
             ON wr.id = p.wrf_photo_rates_id
             WHERE tp.tag_id =".$tag_id."
             AND p.group_id =".$group['id']."
             ORDER BY p.moleculename ASC;";
    
        $photo_reaction = pg_query($con, $photolysis_query);
    
        while($p = pg_fetch_array($photo_reaction)){
    
            $equation_index += 1;
    
            $p_array = []; // array of strings, each a product of coefficient and molecule
            $p_products = pg_execute($con,"get_kpp_products",array($p['id']));
            while($pp = pg_fetch_array($p_products)){
                if ($pp['coefficient']){
                    $p_array[] = $pp['coefficient']." ".$pp['moleculename'];
                } else {
                    $p_array[] = $pp['moleculename'];
                }
            }
            $product_string = implode("+",$p_array); // combine products for complete yield
    
            $reaction_string = $p['moleculename']."+hv=".$product_string; // reactants
    

            if ($p['wrcoeff']==1.0){
                $rate_string = "j(Pj_".$p['wrname'].") ";
            } else {
                $rate_string = $p['wrcoeff']."_dp*j(Pj_".$p['wrname'].") ";
            }

            $jstring = "J".$p['id'];
            $lab = "{".$equation_index.":".$jstring."} ";
    
            $pad_string = " ";
            $line = $lab.str_pad($reaction_string, 80, $pad_string, STR_PAD_RIGHT);
            $line .= ": " . $rate_string . " ;\n";
    
            fwrite($eqn_file,$line);
        }
    }

    // chemical reactions
    fwrite($eqn_file,"// gas phase reactions\n");
    // get reactions for a tag


    // queries to find reactants, products
    $result = pg_prepare($con,"get_r_kpp_products",
        "SELECT moleculename, coefficient 
         FROM reactionproducts AS rp 
         WHERE rp.reaction_id = $1");

    $result = pg_prepare($con,"get_r_kpp_reactants",
        "SELECT moleculename
         FROM reactionreactants AS rr 
         WHERE rr.reaction_id = $1");

    $result = pg_prepare($con,"get_group_reactions",
           "SELECT r.id, label, cph, r1, r2, r3, r4, r5, r.group_id, wcr.name
            FROM reactions AS r 
            INNER JOIN tag_reactions AS tr 
            ON tr.reaction_id=r.id 
            LEFT JOIN wrf_custom_rates AS wcr
            ON wcr.id = r.wrf_custom_rate_id
            WHERE tr.tag_id = $1
            AND r.group_id = $2
            ORDER BY r.label ASC;");

    $groups = pg_query($con,"SELECT id, description, ordering FROM reaction_groups ORDER BY ordering ASC;");

    $gas_index = 0;

    while($group = pg_fetch_array($groups)){

        fwrite($eqn_file,"// \n");
        fwrite($eqn_file,"// ".$group['description']."\n");
        fwrite($eqn_file,"// \n");

        $reactions = pg_execute($con,"get_group_reactions",array($tag_id,$group['id']));

        // for each reaction ($r)
        while($r = pg_fetch_array($reactions)){

            $equation_index = $equation_index+1;
            $gas_index = $r['id'];
            $lab = "{".$equation_index.":".$gas_index."} ";
    

            // construct rates string
            $rate_string = ": ";
            $include_mass = true;
            if (!is_null($r['r1']) and !is_null($r['r2']) and !is_null($r['r3']) and !is_null($r['r4']) and !is_null($r['r5']) ) {
                $rate_string = sprintf(": JPL_TROE(%e_dp, %.2f_dp, %e_dp, %.2f_dp, %.2f_dp, TEMP, C_M) ;",$r['r1'],$r['r2'],$r['r3'],$r['r4'],$r['r5']);
                $include_mass = false;
            } elseif (!is_null($r['r1']) and !is_null($r['r2']) and !is_null($r['r3']) and !is_null($r['r4']) ) {
                $rate_string = sprintf(": ERROR(%e_dp, %e_dp, %e_dp, %e_dp, TEMP, C_M) ;",$r['r1'],$r['r2'],$r['r3'],$r['r4']);
            } elseif (!is_null($r['r1']) and !is_null($r['r2']) and !is_null($r['r3'])) {
                $rate_string = sprintf(": ERROR(%e_dp, %e_dp, %e_dp, TEMP, C_M) ;",$r['r1'],$r['r2'],$r['r3']);
            } elseif (!is_null($r['r1']) and !is_null($r['r2']) ) {
                $rate_string = sprintf(": ARR2(%e_dp, %.2f_dp, TEMP) ;",$r['r1'],-$r['r2']);
            } elseif (!is_null($r['r1']) ) {
                $rate_string = sprintf(": %e_dp;",$r['r1']);
            } else if(strpos($r['label'],"usr_") !== false){
                 $rate_string .= $r['name'].";";
            } else {
                $rate_string = ": ERROR(".$r['id'].") ;";
            }

            // construct reactants string
            $no_m_r_array = []; // for testing against species-level reactants
            $r_array = [];
            $r_reactants = pg_execute($con,"get_r_kpp_reactants",array($r['id']));
            while($rr = pg_fetch_array($r_reactants)){
                if ($rr['moleculename'] != 'M') {
                    $no_m_r_array[]=$rr['moleculename'];
                }
                if ($include_mass) {
                    $r_array[] = $rr['moleculename'];
                } elseif ($rr['moleculename'] != 'M') {
                    $r_array[] = $rr['moleculename'];
                }
            }
            // test to see if matches species-level reactants
            $reactants_string = implode("+",$r_array);

            // construct products string
            $p_array = [];
            foreach ($sdiags as &$sdiag){
              if(count($no_m_r_array) > 1){
                if ( ( in_array($no_m_r_array[0],$sdiag['l1']) && in_array($no_m_r_array[1],$sdiag['l2']) ) || (in_array($no_m_r_array[1],$sdiag['l1']) && in_array($no_m_r_array[0],$sdiag['l2']))){
                    $p_array[]=$sdiag['name'];
                    $sdiag['foundinmech'] = true;  // keep track if the diagnostic "molecule" has been added to any product list
                }
              }
            }

            $r_products = pg_execute($con,"get_r_kpp_products",array($r['id']));
            while($rp = pg_fetch_array($r_products)){
                if ($include_mass) {
                    if($rp['coefficient']){
                        $p_array[] = $rp['coefficient']." ".$rp['moleculename'];
                    } else {
                        $p_array[] = $rp['moleculename'];
                    }
                } elseif ($rp['moleculename'] != 'M') {
                    if($rp['coefficient']){
                        $p_array[] = $rp['coefficient']." ".$rp['moleculename'];
                    } else {
                        $p_array[] = $rp['moleculename'];
                    }
                }
            }

            $products_string = implode("+",$p_array);

            if(empty($products_string)){
                $products_string = 'M';
            }

            // write line to file
            // pad each string on the right with spaces to attempt somewhat formatted output
            $pad_string = " ";
            $line = str_pad($lab, 10, $pad_string, STR_PAD_RIGHT);
            $line .= $reactants_string. "=". $products_string;
            $line = str_pad($line, 80, $pad_string, STR_PAD_RIGHT);
            $line .=  $rate_string . "\n";
            fwrite($eqn_file,$line);
        }
    }

    fwrite($rpt_file,  "\n Diagnostics Appearing products\n");
    fwrite($b_rpt_file,"\n Diagnostics Appearing as products\n");
    foreach ($sdiags as $sdiag){
        fwrite($rpt_file," ".$sdiag['name']."\n");
        fwrite($b_rpt_file," ".$sdiag['name']."\n");
    }
    
    // close the mechanism file
    fclose($eqn_file);
 
    // copy eqn_file to b_eqn_file (and spc_file similarly)
    if (!copy($wrf_dir."/".$target_file_name.".eqn", $boxmox_dir."/".$target_file_name.".eqn")) {
        echo "failed to copy eqn_file...\n";
    }

    if (!copy($wrf_dir."/".$target_file_name.".spc", $boxmox_dir."/".$target_file_name.".spc")) {
        echo "failed to copy spc_file...\n";
    }

    // construct the def file 
    $b_header = file_get_contents("/home/www/html/data/boxmox_header.def");
    $header = file_get_contents("/home/www/html/data/header.def");
    $footer = file_get_contents("/home/www/html/data/footer.def");

    $spc_file_name = "#include ".$target_file_name.".spc\n";
    $eqn_file_name = "#include ".$target_file_name.".eqn\n";

    fwrite($def_file,"#include atoms_red\n");
    fwrite($def_file,$spc_file_name);
    fwrite($def_file,$eqn_file_name);

    fwrite($b_def_file,"#include atoms_red\n");
    fwrite($b_def_file,$spc_file_name);
    fwrite($b_def_file,$eqn_file_name);

    fwrite($def_file,$header);
    fwrite($b_def_file,$b_header);

    $query =     
        "SELECT wr.id, wr.name, wr.code
         FROM wrf_custom_rates AS wr
         INNER JOIN reactions AS r
               ON r.wrf_custom_rate_id = wr.id
         INNER JOIN tag_reactions as tr
               ON r.id = tr.reaction_id
         WHERE tr.tag_id = ".$tag_id." ;" ;

    $wrf_functions_array = pg_query($con,$query);

    while($wrf_function = pg_fetch_array($wrf_functions_array)){
        fwrite($def_file, $wrf_function['code']);
        fwrite($def_file, "\n");
        fwrite($def_file, "\n");
        fwrite($b_def_file, $wrf_function['code']);
        fwrite($b_def_file, "\n");
        fwrite($b_def_file, "\n");
    }

    fwrite($def_file,$footer);
    fwrite($b_def_file,$footer);

    fclose($def_file);
    fclose($b_def_file);

    return;
}

function write_cesm_tag_file($tag_dir,$target_file_name,$tag_id, $mechanism_id){

    global $con;
    // write file $target_file_name with data in $tag_id
    $cesm_dir = $tag_dir.'/cesm';

    if(!is_dir($cesm_dir)) {
        mkdir($cesm_dir);
    }

    $tag_filename = $cesm_dir."/".$target_file_name.".in";
    $tag_file = fopen($cesm_dir."/".$target_file_name.".in",'w');
    $rpt_file = fopen($cesm_dir."/".$target_file_name.".rpt",'w');
    $species_rpt = fopen($cesm_dir."/".$target_file_name.".species",'w');
    $namelist = fopen($cesm_dir."/".$target_file_name.".atm_in",'w');

// collect species-level diagnostics to namelist
    $sql_q="
        SELECT sd.id, sd.name, sd.species_id, sd.family_id, sd.species_id2, sd.family_id2,
               sp1.name as sp1name, fm1.name as fm1name, sp2.name as sp2name, fm2.name as fm2name
        FROM sdiags AS sd
        INNER JOIN mechanism_sdiags as mws
        ON mws.sdiag_id=sd.id
        LEFT JOIN molecules AS sp1
        ON sp1.id=sd.species_id
        LEFT JOIN molecules AS sp2
        ON sp2.id=sd.species_id2
        LEFT JOIN families AS fm1
        ON fm1.id=sd.family_id
        LEFT JOIN families AS fm2
        ON fm2.id=sd.family_id2
        WHERE mws.mechanism_id = $1;
        ";

    $sdiagslist = pg_query_params($con, $sql_q, array($mechanism_id));
    $sdiags = array();
    fwrite($rpt_file,   "\n Species-level Diagnositic Definitions \n");
    while($diag = pg_fetch_assoc($sdiagslist))
    {
       $diagrow = array();
       $diagrow['name'] = $diag['name'];
       $diagrow['labellist'] = array();
       $diagrow['foundinmech'] = false;
       fwrite($rpt_file, $diag['name'].": ");
       if ($diag['species_id'] ) {
         $mole=  pg_query($con,'SELECT name from molecules where id='.$diag['species_id']);
         if($mole=pg_fetch_assoc($mole)){
             $diagrow['l1']=array($mole['name']);
         }
       }
       if ($diag['family_id'] ) {
         $diagrow['l1']=array();
         $molelist=  pg_query($con,'
              SELECT m.name from species_families 
              INNER JOIN molecules AS m
              on m.id=species_families.species_id
              WHERE species_families.families_id='.$diag['family_id']);
         while($mole=pg_fetch_assoc($molelist)){
             array_push($diagrow['l1'],$mole['name']);
         }
       }
       fwrite($rpt_file, json_encode($diagrow['l1'])." , ");
       if ($diag['species_id2'] ) {
         $mole=  pg_query($con,'SELECT name from molecules where id='.$diag['species_id2']);
         if($mole=pg_fetch_assoc($mole)){
             $diagrow['l2']=array($mole['name']);
         }
       }
       if ($diag['family_id2'] ) {
         $diagrow['l2']=array();
         $molelist=  pg_query($con,'
              SELECT m.name from species_families 
              INNER JOIN molecules AS m
              on m.id=species_families.species_id
              WHERE species_families.families_id='.$diag['family_id2']);
         while($mole=pg_fetch_assoc($molelist)){
             array_push($diagrow['l2'],$mole['name']);
         }
       }
       fwrite($rpt_file, json_encode($diagrow['l2'])."\n");
       array_push($sdiags,$diagrow);
    }



// get tag information
    $tagresult = pg_query($con,
       "SELECT t.id, t.given_name, u.initials, b.name AS branchname, b.id AS branch_id, t.date, t.buggy , t.filename
        FROM tags AS t
        INNER JOIN users AS u
        ON u.id=t.user_id
        INNER JOIN branches AS b
        ON b.id=t.branch_id
        WHERE t.id=".$tag_id."
        ORDER BY date DESC;");

    while ($tag = pg_fetch_array($tagresult))
    {
        $tagv['id'] =  $tag['id'];
        $tagv['given_name']=  $tag['given_name'];
        $tagv['initials'] =  $tag['initials'];
        $tagv['branchname'] =  $tag['branchname'];
        $tagv['branch_id'] =  $tag['branch_id'];
        $tagv['date'] =  $tag['date'];
        $tagv['buggy'] = ($tag['buggy']=='t');
        $tagv['filename'] = $tag['filename'];
        $tagv['previousComments'] = get_all_comments_for_tag($tagv['id']);
    }

// header
    

    // write header to file
    fwrite($tag_file,"* Comments\n");
    fwrite($tag_file,"* User-given Tag Description: ".$tagv['given_name']."\n");
    fwrite($tag_file,"* Tag database identifier : ".$tagv['filename']."\n");
    fwrite($tag_file,"* Tag created by : ".$tagv['initials']."\n");
    fwrite($tag_file,"* Tag created from branch : ".$tagv['branchname']."\n");
    fwrite($tag_file,"* Tag created on : ".$tagv['date']."\n");
    fwrite($tag_file,"* Comments for this tag follow:\n");
    foreach ($tagv['previousComments'] as &$t ){
        fwrite($tag_file,"*     ".$t."\n");
    }

// molecules
    // write molecule header 
    fwrite($tag_file,"\n      SPECIES\n");
    fwrite($tag_file,"\n      Solution\n");

    //select unique molecules in tag
    $phot_react = "SELECT moleculename, formula, transport, solve 
            FROM photolysis AS p 
            INNER JOIN molecules AS m ON m.name=p.moleculename 
            INNER JOIN tag_photolysis AS tp ON tp.photolysis_id=p.id 
            WHERE moleculename <> 'H2O' AND tp.tag_id = ".$tag_id." ";
    $phot_prod = "SELECT moleculename, formula, transport, solve 
            FROM photolysisproducts AS pp 
            INNER JOIN molecules AS m ON m.name=pp.moleculename 
            INNER JOIN tag_photolysis AS tp ON tp.photolysis_id=pp.photolysisid 
            WHERE moleculename <> 'H2O' AND tp.tag_id = ".$tag_id." ";
    $chem_react = "SELECT moleculename, formula, transport, solve 
            FROM reactionreactants AS rr 
            INNER JOIN molecules AS m ON m.name=rr.moleculename 
            INNER JOIN tag_reactions AS tr ON tr.reaction_id=rr.reaction_id 
            WHERE moleculename <> 'H2O' AND tr.tag_id = ".$tag_id." ";
    $chem_prod = "SELECT moleculename, formula, transport, solve 
            FROM reactionproducts AS rp 
            INNER JOIN molecules AS m ON m.name=rp.moleculename 
            INNER JOIN tag_reactions AS tr ON tr.reaction_id=rp.reaction_id 
            WHERE moleculename <> 'H2O' AND tr.tag_id = ".$tag_id." ";

    $molecules_in_tag_query = $phot_react." UNION ".$phot_prod." UNION ".$chem_react." UNION ".$chem_prod." ORDER BY transport ASC, moleculename;";


    $transported_phot_react = "
            SELECT moleculename, formula, description, source, solve, wet_dep, dry_dep
            FROM photolysis AS p 
            INNER JOIN molecules AS m ON m.name=p.moleculename 
            INNER JOIN tag_photolysis AS tp ON tp.photolysis_id=p.id 
            WHERE tp.tag_id = $1
            AND moleculename <> 'H2O'
            AND moleculename NOT IN (
                -- not transported
                SELECT name AS moleculename 
                FROM molecules AS moles
                INNER JOIN mechanism_nottransported AS nt 
                ON moles.id = nt.species_id 
                WHERE mechanism_id = $2
                UNION
                -- nor in fixed
                SELECT name AS moleculename
                FROM molecules 
                INNER JOIN mechanism_fixed
                ON mechanism_fixed.species_id=molecules.id
                WHERE mechanism_fixed.mechanism_id=$2
            )
            ";

    $transported_chem_react = "
            SELECT moleculename, formula, description, source, solve , wet_dep, dry_dep
            FROM reactionreactants AS rr 
            INNER JOIN molecules AS m ON m.name=rr.moleculename 
            INNER JOIN tag_reactions AS tr ON tr.reaction_id=rr.reaction_id 
            WHERE tr.tag_id = $1
            AND moleculename <> 'H2O'
            AND moleculename NOT IN (
                -- not transported
                SELECT name AS moleculename 
                FROM molecules AS moles
                INNER JOIN mechanism_nottransported AS nt 
                ON moles.id = nt.species_id 
                WHERE mechanism_id = $2
                UNION
                -- nor in fixed
                SELECT name AS moleculename
                FROM molecules 
                INNER JOIN mechanism_fixed
                ON mechanism_fixed.species_id=molecules.id
                WHERE mechanism_fixed.mechanism_id=$2
                )
            ";

    $transported_externals_in_mechanism_query ="
            SELECT DISTINCT m.name as moleculename, m.formula, m.description, m.source, m.solve, m.wet_dep, m.dry_dep
            FROM molecules AS m
            INNER JOIN mechanism_externals AS me ON me.mechanism_id = $2
            INNER JOIN externals AS e ON e.id = me.external_id         
            INNER JOIN species_externals AS se ON se.species_id=m.id 
            WHERE se.external_id = e.id 
            AND m.name NOT IN(SELECT name 
                FROM molecules AS moles
                INNER JOIN mechanism_nottransported AS nt 
                ON moles.id = nt.species_id 
                WHERE mechanism_id = $2
                )
           ";

    $transported_reactants_in_tag_query = $transported_phot_react." UNION ".$transported_chem_react." UNION ".$transported_externals_in_mechanism_query." ORDER BY moleculename;";

    $nontransported_phot_react = "
            SELECT m.name as moleculename, m.formula, m.description, m.source, m.solve, m.wet_dep, m.dry_dep
            FROM photolysis AS p 
            INNER JOIN molecules AS m ON m.name=p.moleculename 
            INNER JOIN tag_photolysis AS tp ON tp.photolysis_id=p.id 
            WHERE tp.tag_id = $1
            AND moleculename <> 'H2O' 
            AND moleculename IN (
                -- not transported
                SELECT name AS moleculename 
                FROM molecules AS moles
                INNER JOIN mechanism_nottransported AS nt 
                ON moles.id = nt.species_id 
                WHERE mechanism_id = $2
                )
            AND moleculename NOT IN(
                -- fixed
                SELECT name AS moleculename
                FROM molecules 
                INNER JOIN mechanism_fixed
                ON mechanism_fixed.species_id=molecules.id
                WHERE mechanism_fixed.mechanism_id=$2
                )
            ";

    $nontransported_chem_react = "SELECT m.name as moleculename, m.formula, m.description, m.source, m.solve, m.wet_dep, m.dry_dep
            FROM reactionreactants AS rr 
            INNER JOIN molecules AS m ON m.name=rr.moleculename 
            INNER JOIN tag_reactions AS tr ON tr.reaction_id=rr.reaction_id 
            WHERE tr.tag_id = $1
            AND moleculename <> 'H2O' 
            AND moleculename IN (
                -- not transported
                SELECT name AS moleculename 
                FROM molecules AS moles
                INNER JOIN mechanism_nottransported AS nt 
                ON moles.id = nt.species_id 
                WHERE mechanism_id = $2
                )
            AND moleculename NOT IN(
                -- fixed
                SELECT name AS moleculename
                FROM molecules 
                INNER JOIN mechanism_fixed
                ON mechanism_fixed.species_id=molecules.id
                WHERE mechanism_fixed.mechanism_id=$2
                )
            ";

    $nontransported_externals_in_mechanism_query =
           "SELECT DISTINCT m.name as moleculename, m.formula, m.description, m.source, m.solve, m.wet_dep, m.dry_dep
            FROM molecules AS m
            INNER JOIN mechanism_externals AS me ON me.mechanism_id = $2
            INNER JOIN externals AS e ON e.id = me.external_id         
            INNER JOIN species_externals AS se ON se.species_id=m.id 
            INNER JOIN mechanism_nottransported AS nt ON m.id = nt.species_id 
            WHERE se.external_id = e.id
            ";

    $nontransported_reactants_in_tag_query = $nontransported_phot_react." UNION ".$nontransported_chem_react." UNION ".$nontransported_externals_in_mechanism_query." ORDER BY moleculename;";


    $rdiags_query ="
        SELECT rd.name, rd.formula
        FROM rdiags as rd
        WHERE EXISTS (
            SELECT *
            FROM reaction_rdiags as rr
            INNER JOIN branchreactions as br
            ON br.reaction_id = rr.reaction_id
            AND br.branch_id = $1
            WHERE rr.rdiags_id=rd.id
            UNION
            SELECT *
            FROM photolysis_rdiags as pr
            INNER JOIN branchphotolysis as bp
            ON bp.photolysis_id = pr.photolysis_id
            AND bp.branch_id = $1
            WHERE pr.rdiags_id=rd.id
       )   ;";

    $fixed_query ="
        SELECT name
        FROM molecules 
        INNER JOIN mechanism_fixed
        ON mechanism_fixed.species_id=molecules.id
        WHERE mechanism_fixed.mechanism_id=$1
           ;";

    $extforcing_query ="
        SELECT molecules.name as moleculename, formula, description, source, solve , wet_dep, dry_dep, mf.forcing
        FROM molecules 
        INNER JOIN mechanism_extforcing as mf
        ON mf.species_id=molecules.id
        WHERE mf.mechanism_id= $1
        ORDER BY 
            CASE mf.forcing 
              WHEN '' THEN 1
              WHEN 'File' THEN 2
              WHEN 'Code' THEN 3
              WHEN 'None' THEN 4
              ELSE 5 
            END ;";

    $unsolved_species_query = "
        WITH reactants AS
            (
                SELECT moleculename
                FROM   photolysis AS p 
                INNER JOIN 
                       tag_photolysis AS tp 
                ON     tp.photolysis_id=p.id  
                WHERE  tp.tag_id = ".$tag_id."
                UNION
                SELECT moleculename
                FROM   reactionreactants AS rr 
                INNER JOIN 
                       tag_reactions AS tr 
                ON     tr.reaction_id=rr.reaction_id  
                WHERE  tr.tag_id = ".$tag_id."
           ) 
        SELECT moleculename
        FROM   photolysisproducts AS pp 
        INNER JOIN 
               tag_photolysis AS tp 
        ON     tp.photolysis_id=pp.photolysisid
        WHERE  tp.tag_id = ".$tag_id ."
        AND    moleculename NOT IN (SELECT moleculename FROM reactants)
        UNION
        SELECT moleculename
        FROM   reactionproducts AS rp 
        INNER JOIN 
               tag_reactions AS tr 
        ON     tr.reaction_id=rp.reaction_id
        WHERE  tr.tag_id = ".$tag_id ."
        AND    moleculename NOT IN (SELECT moleculename FROM reactants) 
        ORDER BY moleculename ;";


    // create report of species in mechansim which are not "solution" species.
    $unsolved_result = pg_query($con,$unsolved_species_query);
    fwrite($rpt_file,"Species Appearing only as products\n");
    while($m = pg_fetch_array($unsolved_result)){
        fwrite($rpt_file," ".$m['moleculename']."\n");
    }

    // get an array of {molecules, molecule->formula} strings, [transported, externals, diagnostics, nontransported, H2O]
    $m_array = [];
    $not_trans_array = [];
    $implicit_solve_array = [];
    $explicit_solve_array = [];

    $species_report =[];
    $diags_report =[];

    $trans_molecules_result     = pg_query_params($con,$transported_reactants_in_tag_query,array($tag_id,$mechanism_id));
    $rdiags_result              = pg_query_params($con,$rdiags_query,                      array($mechanism_id));
    $nontrans_molecules_result  = pg_query_params($con,$nontransported_reactants_in_tag_query,array($tag_id,$mechanism_id));
    $fixed_molecules_result     = pg_query_params($con,$fixed_query,                       array($mechanism_id));
    $forcing_result             = pg_query_params($con,$extforcing_query,                  array($mechanism_id));

    while($m = pg_fetch_array($trans_molecules_result)){
        if($m['formula']){
            $m_array[]=" ".$m['moleculename']." -> ".$m['formula'];
        }else{
            $m_array[]=" ".$m['moleculename'];
        }
        if($m['solve']=="explicit"){
            $explicit_solve_array[] =" ".$m['moleculename'];
        }
        if($m['solve']=="implicit"){
            $implicit_solve_array[] =" ".$m['moleculename'];
        }
        $species_report[]=$m['moleculename'].";".$m['formula'].";".$m['description'].";".$m['source'].";".$m['solve'].";".( ($m['wet_dep']==0) ? 'N' :'Y').";".( ($m['dry_dep']==0)? 'N' : 'Y');
    }
    while($m = pg_fetch_array($rdiags_result)){
        if($m['formula']){
            $m_array[]=" ".$m['name']." -> ".$m['formula'];
        }else{
            $m_array[]=" ".$m['name'];
        }
        $explicit_solve_array[] =" ".$m['name'];
        $species_report[]=$m['name'].";".$m['formula'].";Diagnostic;None;Explicit;N;N";
    }
    foreach($sdiags as $sdiag){
        $m_array[]=" ".$sdiag['name'];
        $explicit_solve_array[] =" ".$sdiag['name'];
        $species_report[]=$sdiag['name'].";;Diagnostic;None;Explicit;N;N";
    }
    while($m = pg_fetch_array($nontrans_molecules_result)){
        if($m['formula']){
            $m_array[]=" ".$m['moleculename']." -> ".$m['formula'];
        }else{
            $m_array[]=" ".$m['moleculename'];
        }
        $not_trans_array[] =" ".$m['moleculename'];
        if($m['solve']=="explicit"){
            $explicit_solve_array[] =" ".$m['moleculename'];
        }
        if($m['solve']=="implicit"){
            $implicit_solve_array[] =" ".$m['moleculename'];
        }
        $species_report[]=$m['moleculename'].";".$m['formula'].";".$m['description'].";".$m['source'].";".$m['solve'].";".( ($m['wet_dep']==0) ? 'N' :'Y').";".( ($m['dry_dep']==0)? 'N' : 'Y');
    }

    sort($species_report);
    $species_text="Species_Name;Chemical_Formula;Description;Source;Solver_Method;Wet_Dep;Dry_Dep\n".implode("\n",$species_report);
    fwrite($species_rpt,$species_text);

    $m_array[]=" H2O";
    $implicit_solve_array[] = " H2O";

    $fixed = array();
    $fixed[] = " M";
    while($m = pg_fetch_array($fixed_molecules_result)){
        $fixed[] = " ".$m['name'];
    }

    $file_forced =  "";
    $code_forced =  "";
    while($f = pg_fetch_array($forcing_result)){
       if($f['forcing'] == "File"){
           $file_forced =  $file_forced." ".$f['moleculename']." <- dataset \n";
       } elseif ($f['forcing'] == "Code") {
           $code_forced =  $code_forced." ".$f['moleculename']." \n";
       }
    }


    // join array elements into string with commas and newlines
    $m_text = implode(",\n",$m_array);
    $implicit_text = implode("\n",$implicit_solve_array);
    $explicit_text = implode("\n",$explicit_solve_array);
    $not_trans_text = implode(",\n",$not_trans_array);
    $fixed_text = implode(",",$fixed)."\n";


    // write molecules and formulae to file
    fwrite($tag_file,$m_text);

    // write molecule footer to file
    fwrite($tag_file,"\n\n");
    fwrite($tag_file,"      End Solution\n");
    fwrite($tag_file,"\n\n");
    fwrite($tag_file,"      Fixed\n");
    fwrite($tag_file,$fixed_text);
    fwrite($tag_file,"      End Fixed\n\n");
    fwrite($tag_file,"      Col-int\n");
    fwrite($tag_file," O3 = 0.\n");
    fwrite($tag_file," O2 = 0.\n");
    fwrite($tag_file,"      End Col-int\n\n");
    fwrite($tag_file,"      Not-Transported\n");
    fwrite($tag_file,$not_trans_text);
    fwrite($tag_file,"\n      End Not-Transported\n\n");
    fwrite($tag_file,"   END Species\n");

    // write solution method as implicit for all variables....
    fwrite($tag_file,"\n\n");
    fwrite($tag_file,"   Solution classes\n");
    fwrite($tag_file,"      Explicit\n");
    fwrite($tag_file,$explicit_text."\n");
    fwrite($tag_file,"      End Explicit\n\n");
    fwrite($tag_file,"      Implicit\n");
    fwrite($tag_file,$implicit_text."\n");
    fwrite($tag_file,"      End Implicit\n\n");
    fwrite($tag_file,"   End Solution classes\n");

// CHEMISTRY
    // header
    fwrite($tag_file,"\n\n");
    fwrite($tag_file," CHEMISTRY\n");
    fwrite($tag_file,"      Photolysis\n");

// photolysis
    // get all photolysis reactions and components (for tag);

    $groups = pg_query($con,"SELECT id, description, ordering FROM photolysis_groups ORDER BY ordering ASC;");

    // for each reaction(p_array element), construct product string
    $result = pg_prepare($con,"get_products",
        "SELECT moleculename, coefficient 
         FROM photolysisproducts AS pp 
         WHERE pp.photolysisid = $1");
  
    $result = pg_prepare($con,"get_rdiags", 
         "SELECT r.name as moleculename, pr.coefficient, pr.photolysis_id
          FROM photolysis_rdiags AS pr
          INNER JOIN rdiags AS r on r.id=pr.rdiags_id
          INNER JOIN mechanism_rdiags AS mr ON mr.rdiag_id=pr.rdiags_id
          WHERE mr.mechanism_id=$2
          AND pr.photolysis_id=$1");

    while($group = pg_fetch_array($groups)){

        $photolysis_query =
            "SELECT p.id, p.rate, p.moleculename, p.group_id
             FROM photolysis AS p 
             INNER JOIN tag_photolysis AS tp 
             ON tp.photolysis_id=p.id 
             WHERE tp.tag_id =".$tag_id."
             AND p.group_id =".$group['id']."
             ORDER BY p.moleculename ASC;";
    
        $photo_reaction = pg_query($con,$photolysis_query);

        if(pg_num_rows($photo_reaction) > 0){
            fwrite($tag_file,"*********************************\n");
            fwrite($tag_file,"*** ".$group['description']."\n");
            fwrite($tag_file,"*********************************\n");
        }

        while($p = pg_fetch_array($photo_reaction)){
            $p_array = []; // array of strings, each a product of coefficient and molecule
            $p_products = pg_execute($con,"get_products",array($p['id']));
            while($pp = pg_fetch_array($p_products)){
                if($pp['coefficient']){
                    $p_array[] = $pp['coefficient']."*".$pp['moleculename'];
                } else {
                    $p_array[] = $pp['moleculename'];
                } 
            }
            $r_diags = pg_execute($con,"get_rdiags",array($p['id'],$mechanism_id));
            while($r_diag = pg_fetch_array($r_diags)){
                $p_array[] = $r_diag['coefficient']."*".$r_diag['moleculename'];
            }
            $product_string = implode(" + ",$p_array); // combine products for complete yield
            $product_string .= " ";
            $reaction_string = $p['moleculename']." + hv -> ".$product_string; // reactants
            $rate_string = "[".$p['rate']."] ";
            // construct string for each line of file
            //$photolysis_reaction_string = $rate_string . "      " . $reactant_string . " -> " . $product_string . "\n";
            // pad on the right with spaces to pseudo-format output
    
            $pad_string = " ";
            $line = str_pad($rate_string, 30, $pad_string, STR_PAD_RIGHT);
            $line .= $reaction_string ."\n";
    
            fwrite($tag_file,$line);
        }
    }
    fwrite($tag_file,"      End Photolysis\n\n");
    
// chemical reactions
    fwrite($tag_file,"      Reactions\n");
    // get reactions for a tag

    // queries to find reactants, products
    $result = pg_prepare($con,"get_r_products",
        "SELECT moleculename, coefficient 
         FROM reactionproducts AS rp 
         WHERE rp.reaction_id = $1");

    $result = pg_prepare($con,"get_r_reactants",
        "SELECT moleculename
         FROM reactionreactants AS rr 
         WHERE rr.reaction_id = $1");

    $result = pg_prepare($con,"get_rrdiags",
         "SELECT r.name as moleculename, rr.coefficient
          FROM reaction_rdiags AS rr
          INNER JOIN rdiags AS r on r.id=rr.rdiags_id
          INNER JOIN mechanism_rdiags AS mr ON mr.rdiag_id=rr.rdiags_id
          WHERE mr.mechanism_id=$2
          AND   rr.reaction_id = $1");


    $groups = pg_query($con,"SELECT id, description, ordering FROM reaction_groups ORDER BY ordering ASC;");

    while($group = pg_fetch_array($groups)){

        $reactions_query =
           "SELECT r.id, label, cph, r1, r2, r3, r4, r5, r.group_id
            FROM reactions AS r 
            INNER JOIN tag_reactions AS tr 
            ON tr.reaction_id=r.id 
            WHERE tr.tag_id =".$tag_id."
            AND r.group_id=".$group['id']."
            ORDER BY r.label ASC;";

        $reactions = pg_query($con,$reactions_query);

        if(pg_num_rows($reactions) > 0){
            fwrite($tag_file,"*********************************\n");
            fwrite($tag_file,"*** ".$group['description']."\n");
            fwrite($tag_file,"*********************************\n");
        }

        // for each reaction ($r)
        while($r = pg_fetch_array($reactions)){
            $p_array = [];
            $r_array = [];
            // construct reactants string
            $r_reactants = pg_execute($con,"get_r_reactants",array($r['id']));
            $no_m_r_array = []; // for testing against species-level reactants
            while($rr = pg_fetch_array($r_reactants)){
                $r_array[] = $rr['moleculename'];
                if ($rr['moleculename'] != 'M') {
                    $no_m_r_array[]=$rr['moleculename'];
                }
            }

            foreach ($sdiags as &$sdiag){
              if(count($no_m_r_array) > 1){
                if ( ( in_array($no_m_r_array[0],$sdiag['l1']) && in_array($no_m_r_array[1],$sdiag['l2']) ) || (in_array($no_m_r_array[1],$sdiag['l1']) && in_array($no_m_r_array[0],$sdiag['l2']))){
                    $p_array[]=$sdiag['name'];
                    $sdiag['labellist'][] = $r['label'];
                }
              }
            }

            $reactants_string = implode(" + ",$r_array);
            $reactants_string .= " ";

    
            // construct products string
            $r_products = pg_execute($con,"get_r_products",array($r['id']));
            while($rp = pg_fetch_array($r_products)){
                if($rp['coefficient']){
                    $p_array[] = $rp['coefficient']."*".$rp['moleculename'];
                } else {
                    $p_array[] = $rp['moleculename'];
                } 
            }
            $r_diags = pg_execute($con,"get_rrdiags",array($r['id'], $mechanism_id));
            while($r_diag = pg_fetch_array($r_diags)){
                $p_array[] = $r_diag['coefficient']."*".$r_diag['moleculename'];
            }
            $products_string = implode(" + ",$p_array);
            $products_string .= " ";

    
            // construct rates string
            $rate_string = "";
            if (!is_null($r['r1'])) $rate_string .= "; ".$r['r1'];
            if (!is_null($r['r2'])) $rate_string .= ", ".$r['r2'];
            if (!is_null($r['r3'])) $rate_string .= ", ".$r['r3'];
            if (!is_null($r['r4'])) $rate_string .= ", ".$r['r4'];
            if (!is_null($r['r5'])) $rate_string .= ", ".$r['r5'];
            $rate_string .= " ";
    
            // construct label string
            if($r['cph']){
                $label_string="[".$r['label'].",cph=".$r['cph']."]";
            } else {
                $label_string="[".$r['label']."]";
            } 
            $label_string .= " ";
    
            // write line to file
            // pad each string on the right with spaces to attempt somewhat formatted output
            $pad_string = " ";
            $line = str_pad($label_string, 23, $pad_string, STR_PAD_RIGHT);
            $line .= $reactants_string. " -> ". $products_string;
            $line = str_pad($line, 80, $pad_string, STR_PAD_RIGHT);
            $line .=  $rate_string . "\n";
            fwrite($tag_file,$line);
        }
    }
    fwrite($tag_file,"      End Reactions\n\n");

    $line = array();
    foreach ($sdiags as &$sdiag){
       $labellist = $sdiag['labellist'];
       $line[] = " ".$sdiag['name']." = ".implode(" + ",$labellist);
    }
    $sdiag_string = " '".implode("',\n '",$line)." '\n";

    fwrite($namelist, $sdiag_string);

// add footer

   $version_text ="      Version Options
        machine = nec
        model   = cam
        model_architecture = VECTOR
        vector_length = 32
        architecture = hybrid
        namemod = on
      End Version Options\n";

    fwrite($tag_file,"      Ext Forcing\n");
    fwrite($tag_file,$file_forced);
    fwrite($tag_file,$code_forced);
    fwrite($tag_file,"      End Ext Forcing\n\n");
    fwrite($tag_file,"      End Chemistry\n\n");
    fwrite($tag_file,"      SIMULATION PARAMETERS\n\n");
    fwrite($tag_file,$version_text);
    fwrite($tag_file,"\n\n      End Simulation Parameters\n");

    // close the mechanism file
    fclose($tag_file);

    // run cam preprocessor

/*
    // campp  cam-chem preprocessor skeleton files
    $campp_src = "/home/www/html/campp_skel";
    $campp_dst = $cesm_dir.'/campp';

    mkdir($campp_dst);
    mkdir($campp_dst.'/'.$target_file_name);

    $files1 = scandir($campp_dst);

    recurse_copy($campp_src,$campp_dst);
    chmod($campp_dst.'/campp', 0777);

    // cp (modified) $mech_file to campp directory

    $mech_file = file_get_contents($tag_filename);
    //echo('tag filename'.$tag_filename."\n");

    $campp_header ="BEGSIM\n"."output_unit_number = 7\n";
    $campp_header = $campp_header."output_file        = ".$tagv['filename'].".doc\n";
    $campp_header = $campp_header."procout_path       = ../\n";
    $campp_header = $campp_header."src_path           = ../bkend/\n";
    $campp_header = $campp_header."procfiles_path     = ../procfiles/cam/\n";
    $campp_header = $campp_header."sim_dat_path       = ../".$tagv['filename']."/\n";
    $campp_header = $campp_header."sim_dat_filename   = ".$tagv['filename'].".dat\n";
    $campp_header = $campp_header."\n";
    $campp_header = $campp_header."Comments\n";
    $campp_header = $campp_header."     \" User-given Tag Description: ".$tagv['given_name']."\"\n";
    $campp_header = $campp_header."     \" Tag database identifier : ".$tagv['filename']."\"\n";
    $campp_header = $campp_header."     \" Tag created by : ".$tagv['initials']."\"\n";
    $campp_header = $campp_header."     \" Tag created from branch : ".$tagv['branchname']."\"\n";
    $campp_header = $campp_header."     \" Tag created on : ".$tagv['date']."\"\n";
    $campp_header = $campp_header."     \" Tag created from branch : ".$tagv['branchname']."\"\n";
    $campp_header = $campp_header."     \" Tag created on : ".$tagv['date']."\"\n";
    $campp_header = $campp_header."     \" Comments for this tag follow:\"\n";
    $campp_header = $campp_header."End Comments\n";
    $campp_header = $campp_header.$mech_file;
    $campp_header = $campp_header."ENDSIM\n";

    $target_campp = $campp_dst.'/inputs/';
    $campp_file = fopen($target_campp.$target_file_name.".in",'w');
    file_put_contents($target_campp.$target_file_name.".in", $campp_header);

    $output = shell_exec('cd '.$target_campp.'; ../campp '.$target_file_name.'.in ;');
*/
    return;
}

// Writes the set of Music Box configuration files for a tagged mechanism
// $usrrxt selects the version of the mo_usrrxt.F90 rate constants (see mo_usrrxt_rates)
function write_music_box_tag_file($tag_dir, $target_file_name, $tag_id, $branch_id, $usrrxt = 'cam') {

    global $con;

    $music_box_dir = $tag_dir.'/music_box';
    if(!is_dir($music_box_dir)) {
        mkdir($music_box_dir);
    }

    $music_box_config_dir = $music_box_dir.'/config';
    if(!is_dir($music_box_config_dir)) {
        mkdir($music_box_config_dir);
    }

    $camp_dir = $music_box_config_dir.'/camp_data';
    if(!is_dir($camp_dir)) {
        mkdir($camp_dir);
    }

    // my_config.json is the Music Box configuration
    // camp_data/config.json is the CAMP configuration
    // camp_data/species.json is the CAMP chemical species
    // camp_data/reactions.json is the CAMP reactions
    // camp_data/tolerance.json is the CAMP solver tolerances
    $music_box_config_file = fopen($music_box_config_dir.'/my_config.json', 'w');
    $camp_config_file      = fopen($camp_dir.'/config.json',         'w');
    $camp_tolerance_file   = fopen($camp_dir.'/tolerance.json',      'w');
    $camp_species_file     = fopen($camp_dir.'/species.json',        'w');
    $camp_reactions_file   = fopen($camp_dir.'/reactions.json',      'w');

    write_music_box_config_file($con, $music_box_config_file, $tag_id);
    write_camp_config_file(     $con, $camp_config_file     , $tag_id);
    write_camp_tolerance_file(  $con, $camp_tolerance_file  , $tag_id);
    write_camp_species_file(    $con, $camp_species_file    , $tag_id);
    write_camp_reactions_file(  $con, $camp_reactions_file  , $tag_id, $target_file_name, $usrrxt);

    // close files
    fclose($music_box_config_file);
    fclose($camp_config_file);
    fclose($camp_tolerance_file);
    fclose($camp_species_file);
    fclose($camp_reactions_file);

    print "\n\n";
}

// Writes the Music Box configuration file for a tagged mechanism
function write_music_box_config_file($con, $file, $tag_id) { 

    fwrite($file, "{\n");
    fwrite($file, "  \"box model options\": {\n");
    fwrite($file, "    \"grid\": \"box\",\n");
    fwrite($file, "    \"chemistry time step [min]\": 1.0,\n");
    fwrite($file, "    \"output time step [min]\": 1.0,\n");
    fwrite($file, "    \"simulation length [day]\": 1.0\n");
    fwrite($file, "  },\n");
    fwrite($file, "  \"chemical species\": { },\n");
    fwrite($file, "  \"environmental conditions\": {\n");
    fwrite($file, "    \"temperature\": {\n");
    fwrite($file, "      \"initial value [K]\": 298.0\n");
    fwrite($file, "    },\n");
    fwrite($file, "    \"pressure\": {\n");
    fwrite($file, "      \"initial value [Pa]\": 101325.0\n");
    fwrite($file, "    }\n");
    fwrite($file, "  },\n");
    fwrite($file, "  \"evolving conditions\" : { },\n");
    fwrite($file, "  \"model components\": [\n");
    fwrite($file, "    {\n");
    fwrite($file, "      \"type\": \"CAMP\",\n");
    fwrite($file, "      \"configuration file\": \"camp_data/config.json\",\n");
    fwrite($file, "      \"override species\": {\n");
    fwrite($file, "        \"M\": {\n");
    fwrite($file, "          \"mixing ratio mol mol-1\": 1.0\n");
    fwrite($file, "        }\n");
    fwrite($file, "      },\n");
    fwrite($file, "      \"suppress output\": {\n");
    fwrite($file, "        \"M\": {}\n");
    fwrite($file, "      }\n");
    fwrite($file, "    }\n");
    fwrite($file, "  ]\n");
    fwrite($file, "}\n");

}

// Writes the CAMP configuration file for a tagged mechanism
function write_camp_config_file($con, $file, $tag_id) {

    fwrite($file, "{\n");
    fwrite($file, "  \"camp-files\": [\n");
    fwrite($file, "    \"tolerance.json\",\n");
    fwrite($file, "    \"species.json\",\n");
    fwrite($file, "    \"reactions.json\"\n");
    fwrite($file, "  ]\n");
    fwrite($file, "}\n");

}

// Writes the CAMP tolerances file for a tagged mechanism
function write_camp_tolerance_file($con, $file, $tag_id) {

    fwrite($file, "{\n");
    fwrite($file, "  \"camp-data\": [\n");
    fwrite($file, "    {\n");
    fwrite($file, "      \"type\": \"RELATIVE_TOLERANCE\",\n");
    fwrite($file, "      \"value\": 1.0e-4\n");
    fwrite($file, "    }\n");
    fwrite($file, "  ]\n");
    fwrite($file, "}\n");

}

// Writes the CAMP species file for a tagged mechanism
function write_camp_species_file($con, $file, $tag_id) {

    // CAM uses one gas diffusion coefficient (0.1 cm2 s-1) for the aerosol uptake reactions
    $uptake_species = array();
    $results = pg_query($con, "SELECT DISTINCT reactionreactants.moleculename AS name
                                 FROM reactionreactants
                                 INNER JOIN reactions ON reactions.id = reactionreactants.reaction_id
                                 INNER JOIN tag_reactions ON tag_reactions.reaction_id = reactions.id
                                 WHERE tag_reactions.tag_id = ".intval($tag_id)."
                                   AND reactions.label ILIKE 'usr\\_%\\_aer'");
    while($row = pg_fetch_array($results)) $uptake_species[] = $row['name'];

    $gas_species = tag_gas_species($con, $tag_id);
    fwrite($file, "{\n");
    fwrite($file, "  \"camp-data\": [\n");
    $species_objects = array();
    while($species = pg_fetch_array($gas_species)) {
      $object = "    {\n" .
                "      \"name\": ".json_encode($species['name']).",\n" .
                "      \"type\": \"CHEM_SPEC\"";
      if(!is_null($species['description']) && $species['description'] !== '') {
        $object .= ",\n      \"__description\": ".json_encode($species['description']);
      }
      if(!is_null($species['molecular_weight__g_mol']) && $species['molecular_weight__g_mol'] > 0) {
        $object .= ",\n      \"molecular weight [kg mol-1]\": ".($species['molecular_weight__g_mol']/1000.0);
      }
      if(in_array($species['name'], $uptake_species)) {
        $object .= ",\n      \"diffusion coefficient [m2 s-1]\": 1.0e-5";
      }
      $species_objects[] = $object."\n    }";
    }
    $species_objects[] = "    {\n" .
                         "      \"name\": \"M\",\n" .
                         "      \"type\": \"CHEM_SPEC\",\n" .
                         "      \"tracer type\": \"THIRD_BODY\",\n" .
                         "      \"__description\": \"third-body species\"\n" .
                         "    }\n";
    fwrite($file, implode(",\n", $species_objects));
    fwrite($file, "\n  ]\n");
    fwrite($file, "}\n");

}

// Writes the CAMP reactions file for a tagged mechanism
function write_camp_reactions_file($con, $file, $tag_id, $mechanism_name, $usrrxt = 'cam') {
    $rates    = mo_usrrxt_rates($usrrxt);
    $checksum = $rates['md5'];

    $gas_reactions = tag_gas_reactions($con, $tag_id);
    fwrite($file, "{\n");
    fwrite($file, "  \"comments\": [ \"This mechanism may contain refactored reactions based on custom\",\n");
    fwrite($file, "                \"rate constant functions in mo_usrrxt.F90 in the CAM source code.\",\n");
    fwrite($file, "                \"As this file could change at any time, it is important that you\",\n");
    fwrite($file, "                \"do an md5 checksum of mo_usrrxt.F90 from the version of CAM you\",\n");
    fwrite($file, "                \"are using. The value should be: ".$checksum."\" ],\n");
    fwrite($file, "  \"camp-data\": [\n");
    fwrite($file, "    {\n");
    fwrite($file, "      \"name\": \"".$mechanism_name."\",\n");
    fwrite($file, "      \"type\": \"MECHANISM\",\n");
    fwrite($file, "      \"reactions\": [\n");
    $reaction_objects = array();
    $unsupported_reaction_objects = array();
    $reaction_indent = 8;
    while($reaction = pg_fetch_array($gas_reactions)) {
        switch($reaction['type']) {
            case 'ARRHENIUS':
                $reaction_objects[] = with_musica_name(get_reaction_object_arrhenius($con, $reaction, $reaction_indent), $reaction['label']);
                 break;
            case 'PHOTOLYSIS':
                $reaction_objects[] = get_reaction_object_photolysis($con, $reaction, $reaction_indent);
                break;
            case 'TROE':
                $reaction_objects[] = with_musica_name(get_reaction_object_troe($con, $reaction, $reaction_indent), $reaction['label']);
                break;
            default:
                $usrrxt_object = get_reaction_object_mo_usrrxt($con, $reaction, $tag_id, $reaction_indent, $usrrxt);
                if(!is_null($usrrxt_object)) {
                    $reaction_objects[] = $usrrxt_object;
                    break;
                }
                $rxn = custom_reaction_from_database($con, $reaction);
                $camp_rxns = $rxn->getCampReactions( );
                if(count($camp_rxns)>0) {
                    foreach($camp_rxns as $camp_rxn) {
                        $reaction_objects[] = with_musica_name($camp_rxn->getCampConfiguration( $reaction_indent ), $reaction['label']);
                    }
                } else {
                    $reaction_objects[] = get_reaction_object_surface_or_user_defined($con, $reaction, $reaction_indent);
                };
                break;
        }
    }
    fwrite($file, implode(",\n", $reaction_objects));
    fwrite($file, "\n      ]\n");
    fwrite($file, "    }\n");
    if(count($unsupported_reaction_objects) > 0) {
        fwrite($file, "  ],\n");
        fwrite($file, "  \"comment\": [\n");
        fwrite($file, "    \"These reactions are not yet supported by CAMP, " .
                                          "but exist in the tagged mechanism.\",\n");
        fwrite($file, "    \"They will be ignored during solving.\"\n");
        fwrite($file, "  ],\n");
        fwrite($file, "  \"unsupported reactions\": [\n");
        fwrite($file, implode(",\n", $unsupported_reaction_objects));
        fwrite($file, "\n");
    }
    fwrite($file, "  ]\n");
    fwrite($file, "}\n");
}

// Creates a new CustomReaction object from the database
function custom_reaction_from_database($con, $reaction) : CustomReaction {
    $reactants_query = "SELECT moleculename AS name,
                               COUNT(moleculename) AS qty
                          FROM reactionreactants
                          WHERE reaction_id = ".$reaction['id']."
                          GROUP BY moleculename";
    $reactants_results = pg_query($con, $reactants_query);
    $reactants = array( );
    while($reactant = pg_fetch_array($reactants_results)) {
        $reactants[$reactant['name']] = array('qty' => $reactant['qty']);
    }
    $products_query = "SELECT moleculename AS name, coefficient AS yield
                         FROM reactionproducts
                         WHERE reaction_id = ".$reaction['id'];
    $products_results = pg_query($con, $products_query);
    $products = array( );
    while($product = pg_fetch_array($products_results)) {
        $yield = (is_null($product['yield']) ? 1.0 : $product['yield']);
        if(array_key_exists($product['name'], $products)) {
            $yield += $products[$product['name']]['yield'];
        }
        $products[$product['name']] = array('yield' => $yield);
    }
    return new CustomReaction($reaction['label'], $reactants, $products);
}

// Returns query results for gas-phase chemical species in a tagged mechanism
function tag_gas_species($con, $tag_id) {

    // select species present in mechanism reactions
    $species_query =
      "SELECT mechanism_species.moleculename AS name, description, molecular_weight AS molecular_weight__g_mol
         FROM ( SELECT DISTINCT moleculename
             FROM ( SELECT moleculename
                 FROM ( SELECT moleculename, id
                     FROM photolysis
                   UNION SELECT moleculename, photolysisid AS id
                     FROM photolysisproducts ) AS photolysis
                 INNER JOIN tag_photolysis ON tag_photolysis.photolysis_id = photolysis.id
                 WHERE tag_photolysis.tag_id = ".$tag_id."
               UNION SELECT moleculename
                 FROM ( SELECT moleculename, reaction_id AS id
                     FROM reactionreactants
                   UNION SELECT moleculename, reaction_id AS id
                     FROM reactionproducts ) AS reaction
                 INNER JOIN tag_reactions ON tag_reactions.reaction_id = reaction.id
                 WHERE tag_reactions.tag_id = ".$tag_id." ) AS ms ) AS mechanism_species
         LEFT JOIN molecules ON molecules.name = mechanism_species.moleculename
         WHERE mechanism_species.moleculename <> 'M'
         ORDER BY mechanism_species.moleculename";

    return pg_query($con, $species_query);

}

// Returns query results for gas-phase reactions in a tagged mechanism
function tag_gas_reactions($con, $tag_id) {

    // get the ids and types for all gas-phase reactions
    $reactions_query =
      "SELECT id, 'PHOTOLYSIS' AS type, rate AS label
         FROM photolysis
         INNER JOIN tag_photolysis ON tag_photolysis.photolysis_id = photolysis.id
         WHERE tag_photolysis.tag_id = ".$tag_id."
       UNION SELECT id,
           CASE
             WHEN r1 IS NOT NULL AND r3 IS NULL AND r4 IS NULL AND r5 IS NULL
                  THEN 'ARRHENIUS'
             WHEN r1 IS NOT NULL AND r2 IS NOT NULL AND r3 IS NOT NULL AND
                  r4 IS NOT NULL AND r5 IS NOT NULL THEN 'TROE' 
             ELSE 'UNSUPPORTED'
           END AS type, label
         FROM reactions
         INNER JOIN tag_reactions ON tag_reactions.reaction_id = reactions.id
         WHERE tag_reactions.tag_id = ".$tag_id;

    return pg_query($con, $reactions_query);

}

// Returns the products of a query result (name, yield) as [ name => [ "yield" => sum ] ].
// The database lists a product with a stoichiometric coefficient of 2 (2*O2) as two rows.
// A product with a yield of 1 gets an empty array.
function product_yields($results) {
    $yields = array( );
    while($product = pg_fetch_array($results)) {
        $yield = is_null($product['yield']) ? 1.0 : floatval($product['yield']);
        $yields[$product['name']] = (array_key_exists($product['name'], $yields) ? $yields[$product['name']] : 0.0) + $yield;
    }
    $products = array( );
    foreach($yields as $name => $yield) $products[$name] = $yield == 1.0 ? array( ) : array( "yield" => $yield );
    return $products;
}

// Returns a stringified json object for an Arrhenius reaction
function get_reaction_object_arrhenius($con, $reaction, $indent) {

    // Get the rate constant parameters
    //
    // r1 = A and r2 = E_a/k_B in k = A * e^( - E_a / ( k_B * T ) )
    //
    // where E_a is the activation enery [J], k_B is the Boltzmann constant [J/K],
    // and T is temperature [K].
    //
    $k_B = 1.380649e-23; // Boltzmann constant [J/K]
    $params_query = "SELECT r1 AS a, r2 AS c
                     FROM reactions
                     WHERE id = ".$reaction['id'];
    $params = pg_fetch_assoc(pg_query($con, $params_query));

    // Get the reactants
    $reactants_query = "SELECT moleculename AS name, COUNT(moleculename) AS qty
                          FROM reactionreactants
                          WHERE reaction_id = ".$reaction['id']."
                          GROUP BY moleculename";
    $reactants_results = pg_query($con, $reactants_query);
    $reactants = array();
    while($reactant = pg_fetch_array($reactants_results)) {
        $reactants[$reactant['name']] = array( "qty" => $reactant['qty'] );
    }

    // Get the products
    $products_query = "SELECT moleculename AS name, coefficient AS yield
                         FROM reactionproducts
                         WHERE reaction_id = ".$reaction['id'];
    $products_results = pg_query($con, $products_query);
    $products = product_yields($products_results);

    $rxn = CampReactionArrhenius::builder( )
               ->reactants($reactants)
               ->products( $products )
               ->A(is_null($params['a']) ? 1 : $params['a'])
               ->C(is_null($params['c']) ? 0 : $params['c'])
               ->build( );

    return $rxn->getCampConfiguration( $indent );

}

// Returns a stringified json object for a Troe reaction
function get_reaction_object_troe($con, $reaction, $indent) {

    // Get the rate constant parameters
    //
    // r1 = k0_A
    // r2 = - k0_B
    // r3 = kinf_A
    // r4 = - kinf_B
    // r5 = Fc
    //
    // in k = k0 [M] / ( 1 + k0 [M] / kinf ) * Fc^( 1 + ( 1/N ( log10( k0 [M] / kinf ) )^2 )^-1 )
    //
    // where k0 = k0_A * ( T / 300 K )^( k0_B ), kinf = kinf_A * ( T / 300 K )^( kinf_B ),
    // and T is temperature [K]. N is fixed at 1 for this five-parameter form.
    //
    $params_query = "SELECT r1 AS k0_a, r2 AS k0_b, r3 AS kinf_a, r4 AS kinf_b, r5 AS fc
                     FROM reactions
                     WHERE id = ".$reaction['id'];
    $params = pg_fetch_assoc(pg_query($con, $params_query));

    // Get the reactants
    $reactants_query = "SELECT moleculename AS name, COUNT(moleculename) AS qty
                          FROM reactionreactants
                          WHERE reaction_id = ".$reaction['id']."
                          GROUP BY moleculename";
    $reactants_results = pg_query($con, $reactants_query);
    $reactants = array();
    while($reactant = pg_fetch_array($reactants_results)) {
        $reactants[$reactant['name']] = array( "qty" => $reactant['qty'] );
    }

    // Get the products
    $products_query = "SELECT moleculename AS name, coefficient AS yield
                         FROM reactionproducts
                         WHERE reaction_id = ".$reaction['id'];
    $products_results = pg_query($con, $products_query);
    $products = product_yields($products_results);

    $rxn = CampReactionTroe::builder( )
               ->reactants($reactants)
               ->products( $products )
               ->k0_A(  is_null($params['k0_a'])   ? 1   :  $params['k0_a'])
               ->k0_B(  is_null($params['k0_b'])   ? 0   : -$params['k0_b'])
               ->kinf_A(is_null($params['kinf_a']) ? 1   :  $params['kinf_a'])
               ->kinf_B(is_null($params['kinf_b']) ? 0   : -$params['kinf_b'])
               ->Fc(    is_null($params['fc'])     ? 0.6 :  $params['fc'])
               ->build( );

    return $rxn->getCampConfiguration( $indent );

}

// Returns a stringified json object for a photolysis reaction
function get_reaction_object_photolysis($con, $reaction, $indent) {

    // Get the rate constant parameters
    $params_query = "SELECT rate AS label, moleculename AS species
                     FROM photolysis
                     WHERE id = ".$reaction['id'];
    $params = pg_fetch_assoc(pg_query($con, $params_query));

    // Get the products
    $products_query = "SELECT moleculename AS name, coefficient AS yield
                         FROM photolysisproducts
                         WHERE photolysisid = ".$reaction['id'];
    $products = pg_query($con, $products_query);

    $prefix = "";
    for($i = 0; $i < $indent; ++$i) $prefix .= " ";
    $object = $prefix."{\n" .
              $prefix."  \"type\": \"PHOTOLYSIS\",\n";
    if(!is_null($params['label'])) $object .= $prefix."  \"MUSICA name\": ".json_encode(photolysis_rate_name($params['label'])).",\n";
    $object .= $prefix."  \"reactants\": {\n";
    $object .= $prefix."    \"".$params['species']."\": { }\n";
    $object .= $prefix."  },\n";
    $object .= $prefix."  \"products\": {\n";
    $product_objects = array();
    foreach(product_yields($products) as $name => $product) {
      if(empty($product)) {
        $product_objects[] = $prefix."    ".json_encode($name).": { }";
      } else {
        $product_objects[] = $prefix."    ".json_encode($name).": { \"yield\": ".$product['yield']." }";
      }
    }
    $object .= implode(",\n", $product_objects);
    $object .= "\n".$prefix."  }\n";
    $object .= $prefix."}";

    return $object;
}

// Rate constants from mo_usrrxt.F90 that the CustomReaction classes do not have or that
// changed after the version in test/test_src/CAM. The values depend on the CAM version:
//   'cam'   : ESCOMP/CAM cam_development
//   'jpl20' : JPL Publication 25-1 update
function mo_usrrxt_rates($version) {
    $jpl20 = $version == 'jpl20';
    $md5   = $jpl20 ? 'c29db2c3e60326b73aa9dce98899894b' : '2f5cd173e03c52bd6589fb8235ef7dbd';
    list($pan_f,  $pan_c)  = $jpl20 ? array(1.470588e28, -14063) : array(1.111e28,    -14000);
    list($n2o5_f, $n2o5_c) = $jpl20 ? array(3.333333e26, -11066) : array(1.724138e26, -10840);

    // k = k_forward * factor * exp( C / T ): label => [ forward label, factor, C [K] ]
    $reverse = array(
        'usr_PAN_M'       => array('tag_CH3CO3_NO2',    $pan_f,        $pan_c),
        'usr_XPAN_M'      => array('tag_CH3CO3_NO2',    $pan_f,        $pan_c),
        'usr_FURPAN_M'    => array('tag_CH3CO3_NO2',    1.1 * $pan_f,  $pan_c),
        'usr_PPN_M'       => array('tag_C2H5CO3_NO2',   $pan_f,        $pan_c),
        'usr_MPAN_M'      => array('tag_MCO3_NO2',      $pan_f,        $pan_c),
        'usr_PBZNIT_M'    => array('tag_ACBZO2_NO2',    $pan_f,        $pan_c),
        'usr_TERPAPAN_M'  => array('tag_TERPACO3_NO2',  $pan_f,        $pan_c),
        'usr_TERPA2PAN_M' => array('tag_TERPA2CO3_NO2', $pan_f,        $pan_c),
        'usr_TERPA3PAN_M' => array('tag_TERPA3CO3_NO2', $pan_f,        $pan_c),
        'usr_N2O5_M'      => array('tag_NO2_NO3',       $n2o5_f,       $n2o5_c),
        'usr_HO2NO2_M'    => array('tag_NO2_HO2',       1.0 / 2.1e-27, -10900),
        'usr_CL2O2_M'     => array('tag_CLO_CLO_M',     1.0 / 2.16e-27, -8537) );

    // JPL-19 ternary chemical activation: k = k_troe + k_int * ( 1 - k_troe / k_inf )
    $jpl19 = array(
        'usr_CO_OH' => array('k0_A' => 6.9e-33, 'k0_B' => -2.1, 'k0_D' => 298,
                             'kinf_A' => 1.1e-12, 'kinf_B' => 1.3, 'kinf_D' => 298,
                             'kint_A' => 1.85e-13, 'kint_C' => -65, 'Fc' => 0.6) );
    if($jpl20) {
        $jpl19['usr_HNO3_OH'] = array('k0_A' => 3.9e-31, 'k0_B' => -7.2, 'k0_D' => 298,
                                      'kinf_A' => 1.5e-13, 'kinf_B' => -4.8, 'kinf_D' => 298,
                                      'kint_A' => 3.7e-14, 'kint_C' => 240, 'Fc' => 0.6);
    }

    // k = A * (T/300)^B * exp( C / T ), with the catalysts added to the reactants and products
    $arrhenius = array(
        'usr_SO3_H2O'   => array(array('A' => 8.5e-41, 'C' => 6540), array('H2O')),
        'usr_NBUO'      => array(array('A' => 1.12e9 * pow(300, 1.7),  'B' => 1.7,  'C' => -6139.3), array()),
        'usr_NPENTOA'   => array(array('A' => 2.24e9 * pow(300, 1.7),  'B' => 1.7,  'C' => -6139.3), array()),
        'usr_IPENTOB'   => array(array('A' => 1.12e9 * pow(300, 1.7),  'B' => 1.7,  'C' => -4428.3), array()),
        'usr_C6ALKOHO2' => array(array('A' => 0.303 * pow(300, 3.39),  'B' => 3.39, 'C' => -5905),   array()) );

    // No CAMP rate constant has the form of these rates, so the host model gives them
    $user_defined = array('usr_DMS_OH');

    return array('md5' => $md5, 'reverse' => $reverse, 'jpl19' => $jpl19, 'arrhenius' => $arrhenius,
                 'user_defined' => $user_defined);
}

// Returns the reactants and products of a reaction as [ name => qty ] and [ name => yield ]
function reaction_components($con, $reaction_id) {
    $reactants = array( );
    $results = pg_query($con, "SELECT moleculename AS name, COUNT(moleculename) AS qty
                                 FROM reactionreactants WHERE reaction_id = ".intval($reaction_id)."
                                 GROUP BY moleculename ORDER BY moleculename");
    while($row = pg_fetch_array($results)) $reactants[$row['name']] = intval($row['qty']);
    $products = array( );
    $results = pg_query($con, "SELECT moleculename AS name, coefficient AS yield
                                 FROM reactionproducts WHERE reaction_id = ".intval($reaction_id));
    while($row = pg_fetch_array($results)) {
        $yield = is_null($row['yield']) ? 1.0 : floatval($row['yield']);
        $products[$row['name']] = (array_key_exists($row['name'], $products) ? $products[$row['name']] : 0.0) + $yield;
    }
    return array($reactants, $products);
}

// Returns a stringified json object for a CAMP reaction
function camp_reaction_object($type, $label, $parameters, $reactants, $products, $indent) {
    $object = array('type' => $type, 'MUSICA name' => $label) + $parameters;
    $object['reactants'] = new stdClass( );
    foreach($reactants as $name => $qty) $object['reactants']->$name = $qty == 1 ? new stdClass( ) : array('qty' => $qty);
    $object['products'] = new stdClass( );
    foreach($products as $name => $yield) $object['products']->$name = $yield == 1 ? new stdClass( ) : array('yield' => $yield);
    $json = json_encode($object, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION);
    $json = preg_replace('/\{\s*\}/', '{ }', $json);
    return preg_replace('/^/m', str_repeat(" ", $indent), $json);
}

// Returns a stringified json object for a mo_usrrxt.F90 rate in mo_usrrxt_rates( ), or null
function get_reaction_object_mo_usrrxt($con, $reaction, $tag_id, $indent, $version) {

    $rates = mo_usrrxt_rates($version);
    $label = $reaction['label'];
    list($reactants, $products) = reaction_components($con, $reaction['id']);

    if(array_key_exists($label, $rates['reverse'])) {
        list($forward_label, $factor, $c) = $rates['reverse'][$label];
        $forward = pg_fetch_assoc(pg_query($con,
                     "SELECT r1, r2, r3, r4, r5 FROM reactions
                        INNER JOIN tag_reactions ON tag_reactions.reaction_id = reactions.id
                        WHERE tag_reactions.tag_id = ".intval($tag_id)."
                          AND reactions.label = '".pg_escape_string($con, $forward_label)."'"));
        if(!$forward || is_null($forward['r1']) || is_null($forward['r3'])) {
            print("Warning: ".$label." needs the forward reaction ".$forward_label.", which the tag does not have.\n");
            return null;
        }
        // The Troe rate includes [M], so M is not a reactant or a product
        unset($reactants['M'], $products['M']);
        return camp_reaction_object('TROE', $label, array(
                   'k0_A'   => $forward['r1'] * $factor,
                   'k0_B'   => is_null($forward['r2']) ? 0 : -$forward['r2'],
                   'k0_C'   => $c,
                   'kinf_A' => $forward['r3'] * $factor,
                   'kinf_B' => is_null($forward['r4']) ? 0 : -$forward['r4'],
                   'kinf_C' => $c,
                   'Fc'     => is_null($forward['r5']) ? 0.6 : floatval($forward['r5']) ),
                 $reactants, $products, $indent);
    }
    if(array_key_exists($label, $rates['jpl19'])) {
        unset($reactants['M'], $products['M']);
        // v0 has no JPL-19 type, so the musica converter makes the v1 reaction from these parameters
        return camp_reaction_object('USER_DEFINED', $label,
                                    array('__TERNARY_CHEMICAL_ACTIVATION_JPL19' => $rates['jpl19'][$label]),
                                    $reactants, $products, $indent);
    }
    if(array_key_exists($label, $rates['arrhenius'])) {
        list($parameters, $catalysts) = $rates['arrhenius'][$label];
        foreach($catalysts as $name) {
            $reactants[$name] = (array_key_exists($name, $reactants) ? $reactants[$name] : 0) + 1;
            $products[$name]  = (array_key_exists($name, $products)  ? $products[$name]  : 0) + 1;
        }
        return camp_reaction_object('ARRHENIUS', $label, $parameters, $reactants, $products, $indent);
    }
    if(in_array($label, $rates['user_defined'])) {
        return get_reaction_object_surface_or_user_defined($con, $reaction, $indent);
    }
    return null;
}

// Returns the rate name of a photolysis label. CAM labels can hold more than the name:
//   "jo2_b=userdefined,"  -> "jo2_b"
//   "jpooh->,jch3ooh"     -> "jpooh"
//   "jtepomuc->,.10*jno2" -> "jtepomuc"
function photolysis_rate_name($label) {
    return trim(preg_split('/(=|->)/', $label)[0]);
}

// Adds the CAM reaction label as the "MUSICA name" of a reaction object string
function with_musica_name($object, $label) {
    if(is_null($label) || trim($label) === '') return $object;
    $parts = explode("\n", $object, 2);
    $indent = strlen($parts[0]) - strlen(ltrim($parts[0])) + 2;
    return $parts[0]."\n".str_repeat(" ", $indent)."\"MUSICA name\": ".json_encode(trim($label)).",\n".$parts[1];
}

// Reaction probabilities of the CAM aerosol uptake reactions (usr_<X>_aer), from the
// gamma_<x> parameters in mo_usrrxt.F90
function uptake_reaction_probability($label) {
    $gamma = array(
        'n2o5' => 0.02, 'ho2' => 0.10, 'no2' => 8.0e-6, 'no3' => 0.002, 'glyoxal' => 2.0e-4,
        'isopnita' => 0.005, 'isopnitb' => 0.005, 'onitr' => 0.005, 'honitr' => 0.005,
        'terpnit' => 0.01, 'nterpooh' => 0.01, 'nc4cho' => 0.02, 'nc4ch2oh' => 0.005,
        'isopfdn' => 0.1, 'isopfnp' => 0.1, 'isopn2b' => 0.02, 'isopn1d' => 0.02,
        'isopn4d' => 0.02, 'inoohd' => 0.02, 'inheb' => 0.02, 'inhed' => 0.02, 'macrn' => 0.02,
        'isophfp' => 0.1, 'iepox' => 0.0042, 'dhpmpal' => 0.1, 'iche' => 0.0042,
        'isopfnc' => 0.1, 'isopfdnc' => 0.1, 'terpnt' => 0.02, 'terpnt1' => 0.02,
        'terpnpt' => 0.02, 'terpnpt1' => 0.02, 'terpfdn' => 0.1, 'sqtn' => 0.1,
        'terphfn' => 0.1, 'terpdhdp' => 0.1, 'terpacid' => 0.01 );
    if(!preg_match('/^usr_(.+)_aer$/i', $label, $match)) return null;
    $key = strtolower($match[1]);
    return array_key_exists($key, $gamma) ? $gamma[$key] : null;
}

// Returns a stringified json object for a reaction that has no CAMP rate constant.
// An aerosol uptake reaction with one gas-phase reactant becomes a SURFACE reaction.
// Any other reaction becomes a USER_DEFINED reaction, and the host model gives its rate.
function get_reaction_object_surface_or_user_defined($con, $reaction, $indent) {

    $label = $reaction['label'];
    list($reactants, $products) = reaction_components($con, $reaction['id']);

    $probability = uptake_reaction_probability($label);
    if(!is_null($probability) && count($reactants) == 1 && reset($reactants) == 1) {
        $object = camp_reaction_object('SURFACE', $label, array('reaction probability' => $probability,
                                                               'gas-phase reactant' => key($reactants)),
                                       array( ), $products, $indent);
        // a SURFACE reaction names its products "gas-phase products" and has no reactants
        $object = preg_replace('/\n\s*"reactants": \{ \},/', '', $object);
        return str_replace('"products":', '"gas-phase products":', $object);
    }
    return camp_reaction_object('USER_DEFINED', $label, array( ), $reactants, $products, $indent);
}

// Returns a stringified json object for an unsupported reaction
function get_reaction_object_unsupported($con, $reaction, $indent) {

    // Get the rate constant parameters
    $params_query = "SELECT label
                     FROM reactions
                     WHERE id = ".$reaction['id'];
    $params = pg_fetch_assoc(pg_query($con, $params_query));

    // Get the reactants
    $reactants_query = "SELECT moleculename AS name, COUNT(moleculename) AS qty
                          FROM reactionreactants
                          WHERE reaction_id = ".$reaction['id']."
                          GROUP BY moleculename";
    $reactants = pg_query($con, $reactants_query);

    // Get the products
    $products_query = "SELECT moleculename AS name, coefficient AS yield
                         FROM reactionproducts
                         WHERE reaction_id = ".$reaction['id'];
    $products = pg_query($con, $products_query);

    $prefix = "";
    for($i = 0; $i < $indent; ++$i) $prefix .= " ";
    $object = $prefix."{\n" .
              $prefix."  \"type\": \"UNSUPPORTED\",\n";
    if(!is_null($params['label'])) $object .= $prefix."  \"label\": \"".$params['label']."\",\n";
    $object .= $prefix."  \"reactants\": {\n";
    $reactant_objects = array();
    while($reactant = pg_fetch_array($reactants)) {
      if($reactant['qty'] == 1) {
        $reactant_objects[] = $prefix."    \"".$reactant['name']."\": { }";
      } else {
        $reactant_objects[] = $prefix."    \"".$reactant['name']."\": { \"qty\": ".$reactant['qty']." }";
      }
    }
    $object .= implode(",\n", $reactant_objects);
    $object .= "\n".$prefix."  },\n";
    $object .= $prefix."  \"products\": {\n";
    $product_objects = array();
    foreach(product_yields($products) as $name => $product) {
      if(empty($product)) {
        $product_objects[] = $prefix."    ".json_encode($name).": { }";
      } else {
        $product_objects[] = $prefix."    ".json_encode($name).": { \"yield\": ".$product['yield']." }";
      }
    }
    $object .= implode(",\n", $product_objects);
    $object .= "\n".$prefix."  }\n";
    $object .= $prefix."}";

    return $object;
}
?>
